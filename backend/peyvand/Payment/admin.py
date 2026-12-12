
from django.contrib import admin

from .models import Payment, PayoutRequest


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "order",
        "wallet_top_up",
        "payment_method",
        "payer_type",
        "amount",
        "status",
        "provider",
        "created_at",
        "paid_at",
    )

    list_filter = (
        "status",
        "payment_method",
        "payer_type",
        "provider",
        "created_at",
    )

    search_fields = (
        "id",
        "order__order_number",
        "provider_transaction_id",
        "idempotency_key",
    )

    ordering = ("-created_at",)
    list_per_page = 25
    date_hierarchy = "created_at"

    list_select_related = (
        "order",
        "wallet_top_up",
    )

    fields = (
        "order",
        "wallet_top_up",
        "payment_method",
        "payer_type",
        "amount",
        "status",
        "provider",
        "provider_transaction_id",
        "idempotency_key",
        "paid_at",
        "created_at",
    )

    readonly_fields = fields

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(PayoutRequest)
class PayoutRequestAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "member",
        "amount",
        "iban",
        "status",
        "reviewed_by",
        "created_at",
        "reviewed_at",
        "paid_at",
    )

    list_filter = (
        "status",
        "created_at",
        "reviewed_at",
        "paid_at",
    )

    search_fields = (
        "member__user__phone_number",
        "member__referral_code",
        "iban",
        "payment_tracking_code",
        "reviewed_by__phone_number",
    )

    ordering = ("-created_at",)
    list_per_page = 25
    date_hierarchy = "created_at"

    list_select_related = (
        "member",
        "member__user",
        "reviewed_by",
    )

    fieldsets = (
        ("Payout Information", {
            "fields": (
                "member",
                "amount",
                "iban",
                "status",
            )
        }),

        ("Review Information", {
            "fields": (
                "reviewed_by",
                "reviewed_at",
                "rejection_reason",
            )
        }),

        ("Payment Information", {
            "fields": (
                "payment_tracking_code",
                "paid_at",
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
        "member",
        "amount",
        "iban",
        "status",
        "reviewed_by",
        "reviewed_at",
        "rejection_reason",
        "payment_tracking_code",
        "paid_at",
        "created_at",
        "updated_at",
    )

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
