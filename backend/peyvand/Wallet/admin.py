from django.contrib import admin
from .models import Wallet


@admin.register(Wallet)
class WalletAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "member",
        "balance",
        "is_active",
        "created_at",
        "updated_at",
    )

    list_filter = (
        "is_active",
        "created_at",
    )

    search_fields = (
        "member__user__phone_number",
        "member__referral_code",
    )

    ordering = ("-created_at",)
    list_per_page = 25
    date_hierarchy = "created_at"

    list_select_related = (
        "member",
        "member__user",
    )

    readonly_fields = (
        "member",
        "balance",
        "created_at",
        "updated_at",
    )

    fields = (
        "member",
        "balance",
        "is_active",
        "created_at",
        "updated_at",
    )

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

from django.contrib import admin
from .models import WalletTopUp


@admin.register(WalletTopUp)
class WalletTopUpAdmin(admin.ModelAdmin):
    list_display = (
        "reference_code",
        "wallet",
        "amount",
        "status",
        "created_at",
        "paid_at",
    )

    list_filter = (
        "status",
        "created_at",
        "paid_at",
    )

    search_fields = (
        "reference_code",
        "wallet__member__user__phone_number",
        "wallet__member__referral_code",
    )

    ordering = ("-created_at",)
    list_per_page = 25
    date_hierarchy = "created_at"

    list_select_related = (
        "wallet",
        "wallet__member",
        "wallet__member__user",
    )

    readonly_fields = (
        "reference_code",
        "wallet",
        "amount",
        "status",
        "created_at",
        "paid_at",
    )

    fields = readonly_fields

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

from django.contrib import admin
from .models import LedgerEntry


@admin.register(LedgerEntry)
class LedgerEntryAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "wallet",
        "entry_type",
        "amount",
        "balance_after",
        "source_type",
        "source_id",
        "idempotency_key",
        "created_at",
    )

    list_filter = (
        "entry_type",
        "source_type",
        "created_at",
    )

    search_fields = (
        "idempotency_key",
        "wallet__member__user__phone_number",
        "wallet__member__referral_code",
        "description",
    )

    ordering = ("-created_at",)
    list_per_page = 50
    date_hierarchy = "created_at"

    list_select_related = (
        "wallet",
        "wallet__member",
        "wallet__member__user",
    )

    readonly_fields = (
        "wallet",
        "entry_type",
        "amount",
        "balance_after",
        "source_type",
        "source_id",
        "idempotency_key",
        "description",
        "created_at",
    )

    fields = readonly_fields

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False