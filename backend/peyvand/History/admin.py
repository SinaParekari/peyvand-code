
from django.contrib import admin
from unfold.admin import ModelAdmin
from unfold.contrib.filters.admin import RangeDateTimeFilter

from .models import OrderStatusHistory


@admin.register(OrderStatusHistory)
class OrderStatusHistoryAdmin(ModelAdmin):
    list_filter_submit = True

    list_display = (
        "order",
        "old_status",
        "new_status",
        "changed_by",
        "created_at",
    )

    list_filter = (
        "old_status",
        "new_status",
        ("created_at", RangeDateTimeFilter),
    )

    search_fields = (
        "order__order_number",
        "changed_by__phone_number",
        "description",
    )

    ordering = ("-created_at",)

    list_per_page = 25

    date_hierarchy = "created_at"

    list_select_related = (
        "order",
        "changed_by",
    )

    fields = (
        "order",
        "old_status",
        "new_status",
        "changed_by",
        "description",
        "created_at",
    )

    readonly_fields = fields

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return True

    def has_delete_permission(self, request, obj=None):
        return False
