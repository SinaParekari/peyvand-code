"""
Demo data seeder for the Order app.

Dependencies (must exist first):
    - Member.MemberProfile (with Wallet balance for WALLET orders — run Wallet/demo.py first)
    - CustomerContact.CustomerContact (belonging to each member — run CustomerContact/demo.py first)
    - Product.Product (active products — run Product/demo.py first)
    - user.User (optional staff actor for fulfillment transitions)

Creates idempotently (safe to run multiple times):
    - Order & OrderItem records across ALL statuses:
        * PENDING   (WALLET and PUBLIC_MOCK_LINK)
        * PAID      (WALLET via `submit_order`, PUBLIC_MOCK_LINK via simulated `confirm_payment`)
        * PROCESSING
        * SHIPPED   (with unique tracking_code and shipped_at)
        * DELIVERED (via `mark_order_delivered`, auto-settling RETAIL_PROFIT for PUBLIC_MOCK_LINK)
        * CANCELLED (via `cancel_order`)
        * FAILED    (via `change_order_status`)
    - Corresponding OrderStatusHistory entries and Payment attempts.

Note: Does NOT call live Zibal APIs. Online order payments are simulated locally
using `Payment.services.create_payment_attempt` + `confirm_payment`.

Usage in Django shell:
    from Order.demo import create_demo_orders
    create_demo_orders()
"""

import random
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from CustomerContact.models import CustomerContact
from History.services import change_order_status, record_order_status_history
from Member.models import MemberProfile
from Order.models import Order
from Order.services import (
    cancel_order,
    create_order,
    mark_order_delivered,
    submit_order,
)
from Payment.models import Payment
from Payment.services import confirm_payment, create_payment_attempt, mark_payment_failed
from Product.models import Product
from Wallet.models import Wallet

User = get_user_model()

ADMIN_ROLES = [
    User.Role.SUPER_ADMIN,
    User.Role.MANAGER,
    User.Role.OPERATOR,
]

# (target_status, payment_method, days_ago, item_count)
ORDER_SCENARIOS = [
    (Order.Status.DELIVERED, Order.PaymentMethod.PUBLIC_MOCK_LINK, 55, 2),
    (Order.Status.DELIVERED, Order.PaymentMethod.WALLET, 48, 2),
    (Order.Status.DELIVERED, Order.PaymentMethod.PUBLIC_MOCK_LINK, 30, 3),
    (Order.Status.SHIPPED, Order.PaymentMethod.PUBLIC_MOCK_LINK, 14, 2),
    (Order.Status.PROCESSING, Order.PaymentMethod.WALLET, 10, 1),
    (Order.Status.PAID, Order.PaymentMethod.PUBLIC_MOCK_LINK, 6, 2),
    (Order.Status.PENDING, Order.PaymentMethod.PUBLIC_MOCK_LINK, 2, 1),
    (Order.Status.PENDING, Order.PaymentMethod.WALLET, 1, 1),
    (Order.Status.CANCELLED, Order.PaymentMethod.PUBLIC_MOCK_LINK, 20, 1),
    (Order.Status.FAILED, Order.PaymentMethod.PUBLIC_MOCK_LINK, 18, 1),
]


def _get_staff_actor():
    return (
        User.objects.filter(role__in=ADMIN_ROLES, is_active=True)
        .order_by("date_joined", "pk")
        .first()
    )


def _simulate_online_order_payment(
    order: Order,
    track_id: str,
    actor,
    should_succeed: bool = True,
) -> Payment:
    payment = create_payment_attempt(
        amount=order.total_retail_price,
        payment_method=Payment.PaymentMethod.ONLINE_MOCK_GATEWAY,
        gateway="ZIBAL",
        order=order,
        payer=order.customer,
        idempotency_key=f"DEMO-ORDER:{order.order_number}:ONLINE",
    )
    payment.provider_transaction_id = track_id
    payment.save(update_fields=["provider_transaction_id"])

    if should_succeed:
        confirm_payment(
            payment=payment,
            verification_result={
                "success": True,
                "already_verified": False,
                "track_id": track_id,
                "amount": order.total_retail_price,
            },
            actor=actor,
        )
        # `confirm_payment` updates order.status directly without logging history.
        record_order_status_history(
            order=order,
            previous_status=Order.Status.PENDING,
            new_status=Order.Status.PAID,
            changed_by=actor,
            reason="[DEMO] Online gateway payment confirmed.",
            metadata={
                "payment_id": payment.pk,
                "track_id": track_id,
            },
        )
    else:
        mark_payment_failed(
            payment=payment,
            reason_code="202",
            reason_message="[DEMO] Customer cancelled or payment failed at gateway.",
            actor=actor,
        )

    return payment


def create_demo_orders(member_limit: int = 12, seed: int = 20261219) -> dict:
    """
    Create deterministic demo orders across all statuses for approved active members
    that have at least one CustomerContact.
    """
    rng = random.Random(seed)
    products = list(Product.objects.filter(is_active=True).order_by("pk"))

    if not products:
        return {
            "created": 0,
            "skipped": 0,
            "message": "No active products found. Run Product/demo.py first.",
        }

    staff_actor = _get_staff_actor()

    members = list(
        MemberProfile.objects.select_related("user")
        .filter(
            approval_status=MemberProfile.ApprovalStatus.APPROVED,
            membership_status=MemberProfile.MembershipStatus.ACTIVE,
            customers__isnull=False,
        )
        .distinct()
        .order_by("tree_depth", "pk")[:member_limit]
    )

    if not members:
        return {
            "created": 0,
            "skipped": 0,
            "message": "No approved active members with customers found.",
        }

    created_count = 0
    skipped_count = 0
    failed_count = 0
    errors = []

    now = timezone.now()

    for member_idx, member in enumerate(members, start=1):
        customers = list(
            CustomerContact.objects.filter(member=member).order_by("pk")
        )
        if not customers:
            continue

        actor = staff_actor or member.user
        wallet = Wallet.objects.filter(member=member).first()

        # Give deeper/earlier members slightly fewer or more scenarios.
        scenarios = (
            ORDER_SCENARIOS
            if member_idx <= 6
            else ORDER_SCENARIOS[:6]
        )

        for slot_idx, (target_status, payment_method, days_ago, item_count) in enumerate(
            scenarios, start=1
        ):
            order_number = f"ORD-DEMO-M{member.pk:03d}-S{slot_idx:02d}"

            if Order.objects.filter(order_number=order_number).exists():
                skipped_count += 1
                continue

            customer = customers[(slot_idx - 1) % len(customers)]
            chosen_products = rng.sample(products, k=min(item_count, len(products)))
            items = [
                {
                    "product": product,
                    "quantity": rng.randint(1, 3),
                }
                for product in chosen_products
            ]

            created_at = now - timedelta(days=days_ago, hours=slot_idx)

            try:
                with transaction.atomic():
                    order = create_order(
                        member=member.user,
                        customer_contact=customer,
                        items=items,
                        payment_method=payment_method,
                        actor=member.user,
                    )

                    # Assign deterministic order_number for idempotent re-runs.
                    order.order_number = order_number
                    order.save(update_fields=["order_number"])

                    # Backdate created_at realistically.
                    Order.objects.filter(pk=order.pk).update(created_at=created_at)
                    order.refresh_from_db()

                    if target_status == Order.Status.PENDING:
                        # Leave order PENDING; optionally add a pending gateway attempt.
                        if (
                            payment_method == Order.PaymentMethod.PUBLIC_MOCK_LINK
                            and slot_idx % 2 == 1
                        ):
                            payment = create_payment_attempt(
                                amount=order.total_retail_price,
                                payment_method=Payment.PaymentMethod.ONLINE_MOCK_GATEWAY,
                                gateway="ZIBAL",
                                order=order,
                                payer=customer,
                                idempotency_key=f"DEMO-ORDER:{order.order_number}:PENDING",
                            )
                            payment.provider_transaction_id = (
                                f"DEMO-ORD-{member.pk}-{slot_idx}-P"
                            )
                            payment.save(update_fields=["provider_transaction_id"])

                    elif target_status == Order.Status.CANCELLED:
                        cancel_order(
                            order=order,
                            actor=member.user,
                            reason="[DEMO] Cancelled by customer before payment.",
                        )

                    elif target_status == Order.Status.FAILED:
                        if payment_method == Order.PaymentMethod.PUBLIC_MOCK_LINK:
                            _simulate_online_order_payment(
                                order=order,
                                track_id=f"DEMO-ORD-{member.pk}-{slot_idx}-F",
                                actor=actor,
                                should_succeed=False,
                            )
                        change_order_status(
                            order=order,
                            new_status=Order.Status.FAILED,
                            actor=actor,
                            reason="[DEMO] Payment failed at gateway.",
                        )

                    else:
                        # PAID, PROCESSING, SHIPPED, or DELIVERED
                        if payment_method == Order.PaymentMethod.WALLET:
                            if wallet is None or not wallet.is_active:
                                raise ValidationError(
                                    f"Member #{member.pk} has no active wallet."
                                )
                            if wallet.balance - wallet.reserved_balance < order.total_member_price:
                                raise ValidationError(
                                    f"Member #{member.pk} has insufficient wallet balance "
                                    f"for demo WALLET order {order_number}."
                                )
                            submit_order(order=order, actor=member.user)
                            wallet.refresh_from_db()
                            order.refresh_from_db()
                        else:
                            _simulate_online_order_payment(
                                order=order,
                                track_id=f"DEMO-ORD-{member.pk}-{slot_idx}-OK",
                                actor=actor,
                                should_succeed=True,
                            )
                            order.refresh_from_db()

                        paid_at = created_at + timedelta(hours=2)
                        Order.objects.filter(pk=order.pk).update(paid_at=paid_at)
                        order.paid_at = paid_at

                        if target_status in {
                            Order.Status.PROCESSING,
                            Order.Status.SHIPPED,
                            Order.Status.DELIVERED,
                        }:
                            order = change_order_status(
                                order=order,
                                new_status=Order.Status.PROCESSING,
                                actor=actor,
                                reason="[DEMO] Preparing order in warehouse.",
                            )

                        if target_status in {
                            Order.Status.SHIPPED,
                            Order.Status.DELIVERED,
                        }:
                            tracking_code = f"TRK-DEMO-{order.order_number}"
                            shipped_at = paid_at + timedelta(days=1)
                            order.tracking_code = tracking_code
                            order.shipped_at = shipped_at
                            order.save(
                                update_fields=["tracking_code", "shipped_at", "updated_at"]
                            )
                            order = change_order_status(
                                order=order,
                                new_status=Order.Status.SHIPPED,
                                actor=actor,
                                reason="[DEMO] Order handed to shipping carrier.",
                                metadata={"tracking_code": tracking_code},
                            )

                        if target_status == Order.Status.DELIVERED:
                            delivered_at = paid_at + timedelta(days=3)
                            order = mark_order_delivered(
                                order=order,
                                actor=actor,
                                delivered_at=delivered_at,
                            )

                    created_count += 1

            except (ValidationError, Exception) as exc:
                failed_count += 1
                errors.append(f"{order_number}: {exc}")

    return {
        "created": created_count,
        "skipped": skipped_count,
        "failed": failed_count,
        "errors": errors[:10],
    }
