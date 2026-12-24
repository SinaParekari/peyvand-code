from django.contrib import admin
from unfold.admin import ModelAdmin
from unfold.contrib.filters.admin import RangeDateTimeFilter

from .models import Notification


@admin.register(Notification)
class NotificationAdmin(ModelAdmin):
    list_filter_submit = True

    list_display = (
        "id",
        "recipient",
        "category",
        "level",
        "title",
        "is_read",
        "created_at",
    )

    list_filter = (
        "category",
        "level",
        "is_read",
        ("created_at", RangeDateTimeFilter),
    )

    search_fields = (
        "title",
        "message",
        "recipient__phone_number",
        "dedupe_key",
    )

    ordering = ("-created_at",)
    list_per_page = 30
    list_select_related = ("recipient",)

    readonly_fields = (
        "recipient",
        "category",
        "level",
        "title",
        "message",
        "action_url",
        "metadata",
        "is_read",
        "read_at",
        "dedupe_key",
        "created_at",
    )

    fields = readonly_fields

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
