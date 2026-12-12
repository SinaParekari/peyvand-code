
from django.conf import settings
from django.db import models
from django.db.models import Q
from Order.models import Order


class OrderStatusHistory(models.Model):

    order = models.ForeignKey(
        "Order.Order",
        on_delete=models.PROTECT,
        related_name="status_history",
    )

    old_status = models.CharField(
        max_length=20,
        choices=Order.Status.choices,
        null=True,
        blank=True,
    )

    new_status = models.CharField(
        max_length=20,
        choices=Order.Status.choices,
    )

    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="order_status_changes",
    )

    description = models.TextField(
        blank=True,
        default="",
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    class Meta:
        ordering = ["-created_at"]

        constraints = [
            models.CheckConstraint(
                condition=(
                    Q(old_status__isnull=True)
                    | ~Q(old_status=models.F("new_status"))
                ),
                name="order_status_history_status_changed",
            ),
        ]

        indexes = [
            models.Index(
                fields=["order", "-created_at"],
                name="order_status_history_idx",
            ),
        ]

    def __str__(self):
        return (
            f"{self.order.order_number}: "
            f"{self.old_status or 'INITIAL'} → {self.new_status}"
        )
#TODO :
"""
### OrderStatusHistory — Model & Service Layer Rules

**Model Rules**

1. Every important Order status change must create a new OrderStatusHistory record.
2. `old_status` may be NULL only for the initial status record.
3. `new_status` must always contain a valid Order status.
4. Prevent records where `old_status == new_status`.
5. Order history records must not be edited or deleted through normal application workflows.
6. Use `PROTECT` for the Order relationship.
7. Use `SET_NULL` for `changed_by` so user deletion does not destroy historical records.
8. Keep history records append-only.

**Service Layer Rules**

1. All Order status changes must go through a centralized `change_order_status()` service.
2. Never update `Order.status` directly from Views, Serializers, Admin actions, or frontend requests.
3. Use `transaction.atomic()` to update the Order and create its history record together.
4. Use `select_for_update()` when retrieving an Order before changing its status.
5. Validate every status transition against the allowed Order state machine.
6. Record the initial `PENDING` status when creating an Order, with `old_status=NULL`.
7. Set `changed_by` to the authenticated user when a user initiates the change.
8. For public checkout or automated system actions, `changed_by` may be NULL.
9. Record the source of automated or customer-initiated changes in a structured field when that functionality is introduced.
10. Do not allow duplicate or meaningless status transitions.
11. Do not use model `save()` overrides or signals as the primary mechanism for creating history records.

**API & Admin Rules**

1. History records should be read-only through the API.
2. Members can only view the history of their own orders.
3. Only authorized users can perform status transitions.
4. Never accept `old_status`, `changed_by`, or arbitrary history records directly from frontend input.
5. Admin interfaces should display history but should not provide ordinary edit or delete actions.

**Important Integrity Rule**

Updating `Order.status` and creating `OrderStatusHistory` must always happen in the same database transaction. If either operation fails, both must roll back.
"""
