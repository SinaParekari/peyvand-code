
from django.contrib import admin

from .models import Order, OrderItem
from django.contrib import admin, messages
from django.core.exceptions import ValidationError

from .models import Order, OrderItem
from .services import (
    mark_order_delivered,
    mark_order_processing,
    mark_order_shipped,
)

class OrderItemInline(admin.TabularInline):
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
class OrderAdmin(admin.ModelAdmin):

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
        "created_at",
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
        "status",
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
        "tracking_code",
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
class OrderItemAdmin(admin.ModelAdmin):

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
