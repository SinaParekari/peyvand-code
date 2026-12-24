
from django.contrib import admin
from unfold.admin import ModelAdmin

from .models import MLMSystemConfig, RankTierConfig


@admin.register(MLMSystemConfig)
class MLMSystemConfigAdmin(ModelAdmin):

    list_display = (
        "id",
        "min_monthly_pbv",
        "min_payout_amount",
        "matching_bonus_rate",
        "max_tree_depth",
        "is_active",
        "updated_at",
    )

    list_filter = (
        "is_active",
        "created_at",
    )

    search_fields = (
        "id",
    )

    ordering = ("-created_at",)

    list_per_page = 25

    fieldsets = (
        ("Qualification Settings", {
            "fields": (
                "min_monthly_pbv",
                "inactivity_threshold_months",
            )
        }),

        ("Payout Settings", {
            "fields": (
                "min_payout_amount",
            )
        }),

        ("Commission Settings", {
            "fields": (
                "matching_bonus_rate",
                "unilevel_rates",
            )
        }),

        ("Network Settings", {
            "fields": (
                "max_tree_depth",
            )
        }),

        ("Configuration Status", {
            "fields": (
                "is_active",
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

@admin.register(RankTierConfig)
class RankTierConfigAdmin(ModelAdmin):

    list_display = (
        "tier_order",
        "name",
        "required_pbv",
        "required_group_bv",
        "required_qualified_frontline",
        "rank_bonus_amount",
        "matching_bonus_eligible",
        "is_active",
    )

    list_filter = (
        "is_active",
        "matching_bonus_eligible",
    )

    search_fields = (
        "name",
    )

    ordering = ("tier_order",)

    list_per_page = 25

    fieldsets = (
        ("Rank Information", {
            "fields": (
                "name",
                "tier_order",
                "is_active",
            )
        }),

        ("Qualification Requirements", {
            "fields": (
                "required_pbv",
                "required_group_bv",
                "required_qualified_frontline",
            )
        }),

        ("Bonus Settings", {
            "fields": (
                "rank_bonus_amount",
                "matching_bonus_eligible",
            )
        }),
    )
