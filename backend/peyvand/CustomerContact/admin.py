
from django.contrib import admin
from .models import CustomerContact


@admin.register(CustomerContact)
class CustomerContactAdmin(admin.ModelAdmin):

    # List page
    list_display = (
        "full_name",
        "phone_number",
        "member",
        "postal_code",
        "created_at",
    )

    list_filter = (
        "created_at",
        "updated_at",
    )

    search_fields = (
        "full_name",
        "phone_number",
        "postal_code",
        "member__user__phone_number",
        "member__referral_code",
    )

    ordering = ("-created_at",)

    list_per_page = 25

    # Detail / Edit page
    fieldsets = (
        ("Customer Information", {
            "fields": (
                "full_name",
                "phone_number",
            )
        }),

        ("Address Information", {
            "fields": (
                "address",
                "postal_code",
            )
        }),

        ("Ownership", {
            "fields": (
                "member",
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
        "created_at",
        "updated_at",
    )
