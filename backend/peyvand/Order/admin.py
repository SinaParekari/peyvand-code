
import logging

from django import forms
from django.contrib import admin, messages
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from import_export import resources
from import_export.admin import ExportMixin
from unfold.admin import ModelAdmin, TabularInline
from unfold.contrib.filters.admin import RangeDateTimeFilter
from unfold.contrib.import_export.forms import SelectableFieldsExportForm

from History.services import (
    ALLOWED_TRANSITIONS,
    change_order_status,
    record_order_status_history,
)

from .models import Order, OrderItem
from .services import (
    cancel_order,
    mark_order_delivered,
    mark_order_processing,
    mark_order_shipped,
    settle_order_retail_profit,
)

logger = logging.getLogger(__name__)


class OrderAdminForm(forms.ModelForm):
    class Meta:
        model = Order
        fields = ("status", "tracking_code")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["status"].choices = list(Order.Status.choices)
        self.fields["status"].help_text = (
            "All statuses can be selected manually. "
            "Setting status to DELIVERED automatically credits retail profit to the member wallet."
        )

    def clean_tracking_code(self):
        value = (self.cleaned_data.get("tracking_code") or "").strip()
        return value or None

class OrderResource(resources.ModelResource):
    class Meta:
        model = Order
        fields = (
            "id",
            "order_number",
            "member__referral_code",
            "customer__full_name",
            "status",
            "payment_method",
            "profit_settlement_method",
            "total_member_price",
            "total_retail_price",
            "total_profit",
            "total_bv",
            "tracking_code",
            "paid_at",
            "shipped_at",
            "delivered_at",
            "created_at",
        )
        export_order = fields


class OrderItemInline(TabularInline):
    model = OrderItem
    extra = 0
    can_delete = False
    show_change_link = True

    fields = (
        "product",
        "quantity",
        "unit_member_price",
        "unit_retail_price",
        "unit_profit",
        "unit_bv",
        "total_member_price",
        "total_retail_price",
        "total_profit",
        "total_bv",
        "product_snapshot",
    )

    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Order)
class OrderAdmin(ExportMixin, ModelAdmin):
    form = OrderAdminForm
    resource_class = OrderResource
    export_form_class = SelectableFieldsExportForm
    list_filter_submit = True

    list_display = (
        "order_number",
        "member",
        "customer",
        "status",
        "payment_method",
        "total_member_price",
        "total_profit",
        "total_bv",
        "tracking_code",
        "created_at",
    )

    list_filter = (
        "status",
        "payment_method",
        "profit_settlement_method",
        "commission_cycle",
        ("created_at", RangeDateTimeFilter),
    )

    search_fields = (
        "order_number",
        "member__user__phone_number",
        "member__referral_code",
        "customer__full_name",
        "customer__phone_number",
        "recipient_name",
        "recipient_phone",
        "tracking_code",
    )

    ordering = ("-created_at",)
    list_per_page = 25
    date_hierarchy = "created_at"

    list_select_related = (
        "member",
        "member__user",
        "customer",
        "commission_cycle",
    )

    inlines = (OrderItemInline,)

    fieldsets = (
        ("Order Information", {
            "fields": (
                "order_number",
                "member",
                "customer",
                "status",
            )
        }),

        ("Payment Information", {
            "fields": (
                "payment_method",
                "profit_settlement_method",
                "public_payment_token",
            )
        }),

        ("Financial Information", {
            "fields": (
                "total_member_price",
                "total_retail_price",
                "total_profit",
                "total_bv",
            )
        }),

        ("Shipping Information", {
            "fields": (
                "recipient_name",
                "recipient_phone",
                "shipping_address",
                "shipping_postal_code",
                "tracking_code",
            )
        }),

        ("Commission Information", {
            "fields": (
                "commission_cycle",
            )
        }),

        ("Order Timeline", {
            "fields": (
                "paid_at",
                "shipped_at",
                "delivered_at",
                "cancelled_at",
            )
        }),

        ("Timestamps", {
            "fields": (
                "created_at",
                "updated_at",
            )
        }),
    )

    readonly_fields = (
        "order_number",
        "member",
        "customer",
        "payment_method",
        "profit_settlement_method",
        "public_payment_token",
        "total_member_price",
        "total_retail_price",
        "total_profit",
        "total_bv",
        "recipient_name",
        "recipient_phone",
        "shipping_address",
        "shipping_postal_code",
        "commission_cycle",
        "paid_at",
        "shipped_at",
        "delivered_at",
        "cancelled_at",
        "created_at",
        "updated_at",
    )

    actions = (
        "mark_orders_processing",
        "mark_orders_shipped",
        "mark_orders_delivered",
    )

    def save_model(self, request, obj, form, change):
        if not change:
            return super().save_model(request, obj, form, change)

        status_changed = "status" in form.changed_data
        tracking_changed = "tracking_code" in form.changed_data

        if not status_changed and not tracking_changed:
            return

        new_status = form.cleaned_data["status"]
        new_tracking_code = (form.cleaned_data.get("tracking_code") or "").strip() or None
        existing = Order.objects.get(pk=obj.pk)

        if not status_changed:
            existing.tracking_code = new_tracking_code
            existing.save(update_fields=["tracking_code", "updated_at"])
            obj.refresh_from_db()
            return

        try:
            old_status = existing.status
            allowed = ALLOWED_TRANSITIONS.get(old_status, set())

            if new_status in allowed and new_status == Order.Status.PROCESSING:
                updated = mark_order_processing(
                    order=existing,
                    actor=request.user,
                )
                if tracking_changed:
                    updated.tracking_code = new_tracking_code
                    updated.save(update_fields=["tracking_code", "updated_at"])
            elif new_status in allowed and new_status == Order.Status.SHIPPED:
                updated = mark_order_shipped(
                    order=existing,
                    actor=request.user,
                    tracking_code=new_tracking_code if tracking_changed else None,
                )
            elif new_status in allowed and new_status == Order.Status.DELIVERED:
                if tracking_changed:
                    existing.tracking_code = new_tracking_code
                    existing.save(update_fields=["tracking_code", "updated_at"])
                updated = mark_order_delivered(
                    order=existing,
                    actor=request.user,
                )
            elif new_status in allowed and new_status == Order.Status.CANCELLED:
                updated = cancel_order(
                    order=existing,
                    actor=request.user,
                    reason="Cancelled from Django admin.",
                )
                if tracking_changed:
                    updated.tracking_code = new_tracking_code
                    updated.save(update_fields=["tracking_code", "updated_at"])
            elif new_status in allowed:
                updated = change_order_status(
                    order=existing,
                    new_status=new_status,
                    actor=request.user,
                    reason="Status updated from Django admin.",
                )
                if tracking_changed:
                    updated.tracking_code = new_tracking_code
                    updated.save(update_fields=["tracking_code", "updated_at"])
                logger.info(
                    "order.admin_status_updated order_id=%s order_number=%s "
                    "old_status=%s new_status=%s actor_id=%s",
                    updated.pk,
                    updated.order_number,
                    old_status,
                    new_status,
                    getattr(request.user, "pk", None),
                )
            else:
                # Allow manual override to any Order.Status from Django admin.
                with transaction.atomic():
                    locked = Order.objects.select_for_update().get(pk=existing.pk)
                    now = timezone.now()
                    update_fields = ["status", "updated_at"]
                    locked.status = new_status

                    if tracking_changed:
                        locked.tracking_code = new_tracking_code
                        update_fields.append("tracking_code")

                    if new_status == Order.Status.PAID and locked.paid_at is None:
                        locked.paid_at = now
                        update_fields.append("paid_at")
                    elif new_status == Order.Status.SHIPPED and locked.shipped_at is None:
                        locked.shipped_at = now
                        update_fields.append("shipped_at")
                    elif new_status == Order.Status.DELIVERED and locked.delivered_at is None:
                        locked.delivered_at = now
                        update_fields.append("delivered_at")
                    elif new_status == Order.Status.CANCELLED and locked.cancelled_at is None:
                        locked.cancelled_at = now
                        update_fields.append("cancelled_at")

                    locked.save(update_fields=update_fields)

                    record_order_status_history(
                        order=locked,
                        previous_status=old_status,
                        new_status=new_status,
                        changed_by=request.user,
                        reason="Status manually updated from Django admin.",
                    )

                    if new_status == Order.Status.DELIVERED:
                        settle_order_retail_profit(
                            order=locked,
                            actor=request.user,
                        )

                    from Notification.services import (
                        notify_order_cancelled,
                        notify_order_delivered,
                        notify_order_paid,
                        notify_order_processing,
                        notify_order_shipped,
                    )

                    if new_status == Order.Status.PAID:
                        notify_order_paid(order=locked)
                    elif new_status == Order.Status.PROCESSING:
                        notify_order_processing(order=locked)
                    elif new_status == Order.Status.SHIPPED:
                        notify_order_shipped(order=locked)
                    elif new_status == Order.Status.DELIVERED:
                        notify_order_delivered(order=locked)
                    elif new_status == Order.Status.CANCELLED:
                        notify_order_cancelled(
                            order=locked,
                            reason="تغییر وضعیت دستی توسط مدیر.",
                        )

                    logger.warning(
                        "order.admin_status_overridden order_id=%s order_number=%s "
                        "old_status=%s new_status=%s actor_id=%s",
                        locked.pk,
                        locked.order_number,
                        old_status,
                        new_status,
                        getattr(request.user, "pk", None),
                    )

            # Keep obj synced with DB values set by the service layer.
            obj.refresh_from_db()
        except ValidationError as exc:
            error_msg = " ".join(str(m) for m in exc.messages)
            messages.error(request, f"{existing.order_number}: {error_msg}")
            obj.refresh_from_db()

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.action(description="Mark selected orders as processing")
    def mark_orders_processing(modeladmin, request, queryset):

        success_count = 0
        error_count = 0

        for order in queryset:
            try:
                mark_order_processing(
                    order=order,
                    actor=request.user,
                )
                success_count += 1

            except ValidationError as exc:
                error_count += 1

                messages.error(
                    request,
                    f"{order.order_number}: {exc}",
                )

        if success_count:
            messages.success(
                request,
                f"{success_count} order(s) marked as processing.",
            )

        if error_count:
            messages.warning(
                request,
                f"{error_count} order(s) could not be moved to processing.",
            )

    @admin.action(description="Mark selected orders as shipped")
    def mark_orders_shipped(modeladmin, request, queryset):

        success_count = 0
        error_count = 0

        for order in queryset:
            try:
                mark_order_shipped(
                    order=order,
                    actor=request.user,
                )
                success_count += 1

            except ValidationError as exc:
                error_count += 1

                messages.error(
                    request,
                    f"{order.order_number}: {exc}",
                )

        if success_count:
            messages.success(
                request,
                f"{success_count} order(s) marked as shipped.",
            )

        if error_count:
            messages.warning(
                request,
                f"{error_count} order(s) could not be marked as shipped.",
            )

    @admin.action(description="Mark selected orders as delivered (settles retail profit)")
    def mark_orders_delivered(modeladmin, request, queryset):

        success_count = 0
        error_count = 0

        for order in queryset:
            try:
                mark_order_delivered(
                    order=order,
                    actor=request.user,
                )
                success_count += 1

            except ValidationError as exc:
                error_count += 1

                messages.error(
                    request,
                    f"{order.order_number}: {exc}",
                )

        if success_count:
            messages.success(
                request,
                f"{success_count} order(s) marked as delivered.",
            )

        if error_count:
            messages.warning(
                request,
                f"{error_count} order(s) could not be delivered.",
            )


@admin.register(OrderItem)
class OrderItemAdmin(ModelAdmin):

    list_display = (
        "order",
        "product",
        "quantity",
        "unit_member_price",
        "unit_retail_price",
        "total_member_price",
        "total_profit",
        "total_bv",
    )

    list_filter = (
        "order__status",
    )

    search_fields = (
        "order__order_number",
        "order__member__user__phone_number",
        "order__customer__full_name",
        "product_snapshot__name",
    )

    ordering = ("-order__created_at",)
    list_per_page = 25

    list_select_related = (
        "order",
        "product",
        "order__member",
        "order__customer",
    )

    fields = (
        "order",
        "product",
        "quantity",
        "unit_member_price",
        "unit_retail_price",
        "unit_profit",
        "unit_bv",
        "total_member_price",
        "total_retail_price",
        "total_profit",
        "total_bv",
        "product_snapshot",
    )

    readonly_fields = fields

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
