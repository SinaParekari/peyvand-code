
# Register your models here.



import logging

from django.contrib import admin
from import_export import resources
from import_export.admin import ExportMixin
from unfold.admin import ModelAdmin
from unfold.contrib.filters.admin import RangeDateTimeFilter
from unfold.contrib.import_export.forms import SelectableFieldsExportForm

from .models import MemberProfile

logger = logging.getLogger(__name__)
TRACKED_ADMIN_FIELDS = (
    "approval_status",
    "membership_status",
    "sponsor",
    "current_rank",
)


class MemberProfileResource(resources.ModelResource):
    class Meta:
        model = MemberProfile
        fields = (
            "id",
            "user__phone_number",
            "user__first_name",
            "user__last_name",
            "referral_code",
            "sponsor__referral_code",
            "approval_status",
            "membership_status",
            "current_rank__name",
            "tree_depth",
            "iban",
            "created_at",
        )
        export_order = fields


@admin.register(MemberProfile)
class MemberProfileAdmin(ExportMixin, ModelAdmin):
    resource_class = MemberProfileResource
    export_form_class = SelectableFieldsExportForm
    list_filter_submit = True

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
        ("created_at", RangeDateTimeFilter),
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

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        if change:
            changed = [f for f in TRACKED_ADMIN_FIELDS if f in form.changed_data]
            if changed:
                logger.info(
                    "member.admin_updated member_id=%s approval_status=%s "
                    "membership_status=%s changed_fields=%s actor_id=%s",
                    obj.pk,
                    obj.approval_status,
                    obj.membership_status,
                    ",".join(changed),
                    getattr(request.user, "pk", None),
                )
