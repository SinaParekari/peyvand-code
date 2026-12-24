from django.contrib import admin
from import_export import resources
from import_export.admin import ExportMixin
from unfold.admin import ModelAdmin
from unfold.contrib.filters.admin import RangeDateTimeFilter
from unfold.contrib.import_export.forms import SelectableFieldsExportForm

from .models import LedgerEntry, Wallet, WalletTopUp


class WalletResource(resources.ModelResource):
    class Meta:
        model = Wallet
        fields = ("id", "member__referral_code", "balance", "is_active", "created_at", "updated_at")
        export_order = fields


class WalletTopUpResource(resources.ModelResource):
    class Meta:
        model = WalletTopUp
        fields = ("reference_code", "wallet__member__referral_code", "amount", "status", "created_at", "paid_at")
        export_order = fields


class LedgerEntryResource(resources.ModelResource):
    class Meta:
        model = LedgerEntry
        fields = (
            "id",
            "wallet__member__referral_code",
            "entry_type",
            "amount",
            "balance_after",
            "source_type",
            "source_id",
            "description",
            "created_at",
        )
        export_order = fields


@admin.register(Wallet)
class WalletAdmin(ExportMixin, ModelAdmin):
    resource_class = WalletResource
    export_form_class = SelectableFieldsExportForm
    list_filter_submit = True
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
        ("created_at", RangeDateTimeFilter),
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

@admin.register(WalletTopUp)
class WalletTopUpAdmin(ExportMixin, ModelAdmin):
    resource_class = WalletTopUpResource
    export_form_class = SelectableFieldsExportForm
    list_filter_submit = True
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
        ("created_at", RangeDateTimeFilter),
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

@admin.register(LedgerEntry)
class LedgerEntryAdmin(ExportMixin, ModelAdmin):
    resource_class = LedgerEntryResource
    export_form_class = SelectableFieldsExportForm
    list_filter_submit = True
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
        ("created_at", RangeDateTimeFilter),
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