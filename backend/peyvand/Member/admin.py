
# Register your models here.



from django.contrib import admin
from .models import MemberProfile


@admin.register(MemberProfile)
class MemberProfileAdmin(admin.ModelAdmin):

    # List page
    list_display = (
        "user",
        "referral_code",
        "sponsor",
        "approval_status",
        "membership_status",
        "current_rank",
        "tree_depth",
        "created_at",
    )

    list_filter = (
        "approval_status",
        "membership_status",
        "current_rank",
        "tree_depth",
        "created_at",
    )

    search_fields = (
        "user__phone_number",
        "user__first_name",
        "user__last_name",
        "referral_code",
        "sponsor__referral_code",
    )

    ordering = ("-created_at",)

    list_per_page = 25

    # Detail / Edit page
    fieldsets = (
        ("Account Information", {
            "fields": (
                "user",
                "referral_code",
                "iban",
            )
        }),

        ("Network Information", {
            "fields": (
                "sponsor",
                "tree_path",
                "tree_depth",
            )
        }),

        ("Membership Status", {
            "fields": (
                "approval_status",
                "membership_status",
                "current_rank",
                "consecutive_unqualified_months",
            )
        }),

        ("Approval Information", {
            "fields": (
                "approved_by",
                "approved_at",
            )
        }),

        ("Timestamps", {
            "fields": (
                "created_at",
                "updated_at",
            )
        }),
    )

    # Automatically generated fields
    readonly_fields = (
        "referral_code",
        "tree_path",
        "tree_depth",
        "created_at",
        "updated_at",
    )
