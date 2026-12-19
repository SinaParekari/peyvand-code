"""
Demo data seeder / backfill for the History app (OrderStatusHistory).

Dependencies (must exist first):
    - Order.Order (created via Order/demo.py)
    - user.User (optional staff actor for attribution)

Note: Orders created through `Order.services` (`create_order`, `submit_order`,
`change_order_status`, `mark_order_delivered`, `cancel_order`) already emit
OrderStatusHistory rows. This script ensures idempotently that:
    - Every Order has an initial history entry (`old_status=None -> PENDING`).
    - Every Order whose current status is missing a transition entry (for example
      after `confirm_payment()` updates `order.status = PAID` directly) gets the
      missing valid state-machine entries via `record_order_status_history()`.

Usage in Django shell:
    from History.demo import create_demo_order_status_history
    create_demo_order_status_history()
"""

from django.contrib.auth import get_user_model
from django.db import transaction

from History.models import OrderStatusHistory
from History.services import record_order_status_history
from Order.models import Order

User = get_user_model()

ADMIN_ROLES = [
    User.Role.SUPER_ADMIN,
    User.Role.MANAGER,
    User.Role.OPERATOR,
]

# Canonical happy-path / terminal transition chains from PENDING.
TRANSITION_PATHS = {
    Order.Status.PENDING: [],
    Order.Status.PAID: [Order.Status.PAID],
    Order.Status.PROCESSING: [Order.Status.PAID, Order.Status.PROCESSING],
    Order.Status.SHIPPED: [
        Order.Status.PAID,
        Order.Status.PROCESSING,
        Order.Status.SHIPPED,
    ],
    Order.Status.DELIVERED: [
        Order.Status.PAID,
        Order.Status.PROCESSING,
        Order.Status.SHIPPED,
        Order.Status.DELIVERED,
    ],
    Order.Status.CANCELLED: [Order.Status.CANCELLED],
    Order.Status.FAILED: [Order.Status.FAILED],
}

STATUS_REASONS = {
    Order.Status.PENDING: "[DEMO] Order created (backfilled history).",
    Order.Status.PAID: "[DEMO] Order payment confirmed (backfilled history).",
    Order.Status.PROCESSING: "[DEMO] Order moved to processing (backfilled history).",
    Order.Status.SHIPPED: "[DEMO] Order shipped to customer (backfilled history).",
    Order.Status.DELIVERED: "[DEMO] Order delivered to customer (backfilled history).",
    Order.Status.CANCELLED: "[DEMO] Order cancelled (backfilled history).",
    Order.Status.FAILED: "[DEMO] Order failed (backfilled history).",
}


def _get_staff_actor():
    return (
        User.objects.filter(role__in=ADMIN_ROLES, is_active=True)
        .order_by("date_joined", "pk")
        .first()
    )


def create_demo_order_status_history() -> dict:
    """
    Backfill missing OrderStatusHistory rows for existing Orders idempotently.
    """
    staff_actor = _get_staff_actor()
    orders = Order.objects.select_related("member__user").order_by("pk")

    created_count = 0
    skipped_orders = 0

    for order in orders:
        actor = staff_actor or order.member.user
        existing = list(
            OrderStatusHistory.objects.filter(order=order).order_by("created_at", "pk")
        )
        existing_statuses = {entry.new_status for entry in existing}
        has_initial = any(entry.old_status is None for entry in existing)

        order_created = 0

        with transaction.atomic():
            if not has_initial:
                record_order_status_history(
                    order=order,
                    previous_status=None,
                    new_status=Order.Status.PENDING,
                    changed_by=order.member.user,
                    reason=STATUS_REASONS[Order.Status.PENDING],
                )
                existing_statuses.add(Order.Status.PENDING)
                order_created += 1

            expected_chain = TRANSITION_PATHS.get(order.status, [])
            prev_status = Order.Status.PENDING

            for next_status in expected_chain:
                if next_status in existing_statuses:
                    prev_status = next_status
                    continue

                record_order_status_history(
                    order=order,
                    previous_status=prev_status,
                    new_status=next_status,
                    changed_by=actor,
                    reason=STATUS_REASONS.get(
                        next_status, f"[DEMO] Transitioned to {next_status}."
                    ),
                )
                existing_statuses.add(next_status)
                prev_status = next_status
                order_created += 1

        if order_created:
            created_count += order_created
        else:
            skipped_orders += 1

    return {
        "history_entries_created": created_count,
        "orders_already_complete": skipped_orders,
    }
