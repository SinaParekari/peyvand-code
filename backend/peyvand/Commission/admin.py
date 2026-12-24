
from django.contrib import admin
from import_export import resources
from import_export.admin import ExportMixin
from unfold.admin import ModelAdmin
from unfold.contrib.filters.admin import RangeDateTimeFilter
from unfold.contrib.import_export.forms import SelectableFieldsExportForm

from .models import CommissionEntry, MemberMonthlySnapshot, MonthlyCommissionCycle


class MemberMonthlySnapshotResource(resources.ModelResource):
    class Meta:
        model = MemberMonthlySnapshot
        fields = (
            "member__referral_code",
            "cycle__period",
            "sponsor_snapshot__referral_code",
            "personal_bv",
            "group_bv",
            "qualified_frontline_count",
            "qualified",
            "created_at",
        )
        export_order = fields


class CommissionEntryResource(resources.ModelResource):
    class Meta:
        model = CommissionEntry
        fields = (
            "id",
            "member__referral_code",
            "cycle__period",
            "commission_type",
            "amount",
            "calculation_base",
            "rate",
            "level",
            "status",
            "source_member__referral_code",
            "created_at",
        )
        export_order = fields


@admin.register(MonthlyCommissionCycle)
class MonthlyCommissionCycleAdmin(ModelAdmin):

    list_display = (
        "period",
        "status",
        "created_by",
        "started_at",
        "completed_at",
    )

    list_filter = (
        "status",
        "period",
    )

    search_fields = (
        "period",
        "created_by__phone_number",
    )

    ordering = ("-period",)
    list_per_page = 25

    fieldsets = (
        ("Cycle Information", {
            "fields": (
                "period",
                "status",
            )
        }),

        ("Configuration Snapshot", {
            "fields": (
                "config_snapshot",
            )
        }),

        ("Execution Information", {
            "fields": (
                "started_at",
                "completed_at",
            )
        }),

        ("Creation Information", {
            "fields": (
                "created_by",
            )
        }),
    )

    readonly_fields = (
        "status",
        "config_snapshot",
        "started_at",
        "completed_at",
        "created_by",
    )

    def get_readonly_fields(self, request, obj=None):
        if obj is None:
            # Add page
            return (
                "status",
                "config_snapshot",
                "started_at",
                "completed_at",
                "created_by",
            )

        # Change page
        return (
            "period",
            "status",
            "config_snapshot",
            "started_at",
            "completed_at",
            "created_by",
        )

    def save_model(self, request, obj, form, change):
        if not change and not obj.created_by_id:
            obj.created_by = request.user

        super().save_model(request, obj, form, change)

@admin.register(MemberMonthlySnapshot)
class MemberMonthlySnapshotAdmin(ExportMixin, ModelAdmin):
    resource_class = MemberMonthlySnapshotResource
    export_form_class = SelectableFieldsExportForm
    list_filter_submit = True

    # List page
    list_display = (
        "member",
        "cycle",
        "sponsor_snapshot",
        "personal_bv",
        "group_bv",
        "qualified_frontline_count",
        "qualified",
        "created_at",
    )

    list_filter = (
        "qualified",
        "cycle",
        ("created_at", RangeDateTimeFilter),
    )

    search_fields = (
        "member__user__phone_number",
        "member__referral_code",
        "sponsor_snapshot__referral_code",
        "cycle__period",
    )

    ordering = ("-cycle__period", "member_id")

    list_per_page = 25

    # Detail / Edit page
    fieldsets = (
        ("Member Information", {
            "fields": (
                "member",
                "sponsor_snapshot",
                "cycle",
            )
        }),

        ("Sales Performance", {
            "fields": (
                "personal_bv",
                "group_bv",
                "qualified_frontline_count",
            )
        }),

        ("Qualification", {
            "fields": (
                "qualified",
                "unqualified_reason",
            )
        }),

        ("Rank Snapshot", {
            "fields": (
                "rank_snapshot",
            )
        }),

        ("Timestamps", {
            "fields": (
                "created_at",
            )
        }),
    )

    readonly_fields = (
        "member",
        "sponsor_snapshot",
        "cycle",
        "personal_bv",
        "group_bv",
        "qualified_frontline_count",
        "qualified",
        "unqualified_reason",
        "rank_snapshot",
        "created_at",
    )

@admin.register(CommissionEntry)
class CommissionEntryAdmin(ExportMixin, ModelAdmin):
    resource_class = CommissionEntryResource
    export_form_class = SelectableFieldsExportForm
    list_filter_submit = True

    # List page
    list_display = (
        "member",
        "commission_type",
        "amount",
        "cycle",
        "status",
        "source_member",
        "level",
        "created_at",
    )

    list_filter = (
        "commission_type",
        "status",
        "cycle",
        ("created_at", RangeDateTimeFilter),
    )

    search_fields = (
        "member__user__phone_number",
        "member__referral_code",
        "source_member__user__phone_number",
        "source_member__referral_code",
        "source_order__id",
        "cycle__period",
    )

    ordering = ("-created_at",)

    list_per_page = 25

    # Detail / Edit page
    fieldsets = (
        ("Commission Information", {
            "fields": (
                "member",
                "cycle",
                "commission_type",
                "amount",
                "status",
            )
        }),

        ("Calculation Information", {
            "fields": (
                "calculation_base",
                "rate",
                "level",
                "rank_snapshot",
                "calculation_details",
            )
        }),

        ("Source Information", {
            "fields": (
                "source_member",
                "source_order",
            )
        }),

        ("Timestamps", {
            "fields": (
                "created_at",
            )
        }),
    )

    readonly_fields = (
        "member",
        "cycle",
        "commission_type",
        "amount",
        "calculation_base",
        "rate",
        "level",
        "source_member",
        "source_order",
        "rank_snapshot",
        "calculation_details",
        "status",
        "created_at",
    )

    # Disable manual creation
    def has_add_permission(self, request):
        return False

    # Disable deletion
    def has_delete_permission(self, request, obj=None):
        return False

