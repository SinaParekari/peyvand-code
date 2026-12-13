
from Order.models import Order
from .models import OrderStatusHistory
from django.core.exceptions import ValidationError
from django.db import transaction

from Order.models import Order



ALLOWED_TRANSITIONS = {
    Order.Status.PENDING: {
        Order.Status.PAID,
        Order.Status.CANCELLED,
        Order.Status.FAILED,
    },
    Order.Status.PAID: {
        Order.Status.PROCESSING,
        Order.Status.CANCELLED,
    },
    Order.Status.PROCESSING: {
        Order.Status.SHIPPED,
        Order.Status.CANCELLED,
        Order.Status.FAILED,
    },
    Order.Status.SHIPPED: {
        Order.Status.DELIVERED,
    },
    Order.Status.DELIVERED: set(),
    Order.Status.CANCELLED: set(),
    Order.Status.FAILED: set(),
}


def record_order_status_history(
    order: Order,
    previous_status: str | None,
    new_status: str,
    changed_by=None,
    reason: str | None = None,
    metadata: dict | None = None,
) -> OrderStatusHistory:

    if order.pk is None:
        raise ValidationError("Order must be saved first.")

    if previous_status is not None and previous_status not in Order.Status.values:
        raise ValidationError("Invalid previous status.")

    if new_status not in Order.Status.values:
        raise ValidationError("Invalid new status.")

    if previous_status == new_status:
        raise ValidationError("Order status has not changed.")

    if metadata is not None and not isinstance(metadata, dict):
        raise ValidationError("Metadata must be a dictionary.")

    description = reason or ""

    if metadata:
        description = f"{description}\nMetadata: {metadata}".strip()

    return OrderStatusHistory.objects.create(
        order=order,
        old_status=previous_status,
        new_status=new_status,
        changed_by=changed_by,
        description=description,
    )

@transaction.atomic
def change_order_status(
    order: Order,
    new_status: str,
    actor,
    reason: str | None = None,
    metadata: dict | None = None,
) -> Order:

    # Lock the order to prevent concurrent status changes.
    try:
        order = Order.objects.select_for_update().get(pk=order.pk)
    except Order.DoesNotExist:
        raise ValidationError("Order does not exist.")

    previous_status = order.status

    # Validate new status.
    if new_status not in Order.Status.values:
        raise ValidationError("Invalid order status.")

    # Validate transition.
    if new_status not in ALLOWED_TRANSITIONS[previous_status]:
        raise ValidationError(
            f"Cannot change order status from "
            f"{previous_status} to {new_status}."
        )

    # Update order status.
    order.status = new_status
    order.save(update_fields=["status", "updated_at"])

    # Record status history.
    record_order_status_history(
        order=order,
        previous_status=previous_status,
        new_status=new_status,
        changed_by=actor,
        reason=reason,
        metadata=metadata,
    )

    return order

#TODO : incolmplete
