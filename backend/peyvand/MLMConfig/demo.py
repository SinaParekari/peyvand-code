"""
Demo data seeder for the MLMConfig app.

Creates idempotently (safe to run multiple times):
    - One active MLMSystemConfig (matching minimum PBV = 500 and standard rates)
    - Five RankTierConfig tiers (bonuses in Toman):
        * Bronze   : PBV=500, GBV=2,000,  Active Direct=1, Bonus=200,000
        * Silver   : PBV=500, GBV=5,000,  Active Direct=2, Bonus=500,000
        * Gold     : PBV=500, GBV=12,000, Active Direct=3, Bonus=1,000,000
        * Platinum : PBV=500, GBV=30,000, Active Direct=5, Bonus=2,000,000
        * Diamond  : PBV=500, GBV=75,000, Active Direct=8, Bonus=5,000,000

Usage in Django shell:
    from MLMConfig.demo import create_demo_mlm_config
    create_demo_mlm_config()
"""

from decimal import Decimal

from django.db import transaction

from .models import MLMSystemConfig, RankTierConfig

DEMO_SYSTEM_CONFIG = {
    "min_monthly_pbv": Decimal("500.00"),
    "min_payout_amount": Decimal("500000.00"),
    "inactivity_threshold_months": 3,
    "matching_bonus_rate": Decimal("0.1000"),
    "unilevel_rates": {
        "1": "0.10",
        "2": "0.05",
        "3": "0.03",
    },
    "max_tree_depth": 10,
    "is_active": True,
}

# Monthly rank bonus amounts are stored in Toman.
DEMO_RANK_TIERS = [
    {
        "tier_order": 1,
        "name": "Bronze",
        "required_pbv": Decimal("500.00"),
        "required_group_bv": Decimal("2000.00"),
        "required_qualified_frontline": 1,
        "rank_bonus_amount": Decimal("200000.00"),
        "matching_bonus_eligible": False,
        "is_active": True,
    },
    {
        "tier_order": 2,
        "name": "Silver",
        "required_pbv": Decimal("500.00"),
        "required_group_bv": Decimal("5000.00"),
        "required_qualified_frontline": 2,
        "rank_bonus_amount": Decimal("500000.00"),
        "matching_bonus_eligible": True,
        "is_active": True,
    },
    {
        "tier_order": 3,
        "name": "Gold",
        "required_pbv": Decimal("500.00"),
        "required_group_bv": Decimal("12000.00"),
        "required_qualified_frontline": 3,
        "rank_bonus_amount": Decimal("1000000.00"),
        "matching_bonus_eligible": True,
        "is_active": True,
    },
    {
        "tier_order": 4,
        "name": "Platinum",
        "required_pbv": Decimal("500.00"),
        "required_group_bv": Decimal("30000.00"),
        "required_qualified_frontline": 5,
        "rank_bonus_amount": Decimal("2000000.00"),
        "matching_bonus_eligible": True,
        "is_active": True,
    },
    {
        "tier_order": 5,
        "name": "Diamond",
        "required_pbv": Decimal("500.00"),
        "required_group_bv": Decimal("75000.00"),
        "required_qualified_frontline": 8,
        "rank_bonus_amount": Decimal("5000000.00"),
        "matching_bonus_eligible": True,
        "is_active": True,
    },
]


@transaction.atomic
def create_demo_mlm_config() -> dict:
    """
    Create or update the active MLMSystemConfig and the 5 standard RankTierConfig rows.
    Safe to run multiple times without creating duplicates.
    """
    active_config = MLMSystemConfig.objects.filter(is_active=True).first()
    if active_config is None:
        active_config = MLMSystemConfig(**DEMO_SYSTEM_CONFIG)
        active_config.full_clean()
        active_config.save()
        config_created = True
    else:
        for field, value in DEMO_SYSTEM_CONFIG.items():
            setattr(active_config, field, value)
        active_config.full_clean()
        active_config.save()
        config_created = False

    # Avoid unique tier_order collisions if existing rows use different orderings.
    target_names = [t["name"] for t in DEMO_RANK_TIERS]
    target_orders = [t["tier_order"] for t in DEMO_RANK_TIERS]
    existing_by_name = {
        r.name: r
        for r in RankTierConfig.objects.filter(name__in=target_names)
    }
    conflicting = list(
        RankTierConfig.objects.filter(tier_order__in=target_orders).exclude(
            name__in=target_names
        )
    )
    if conflicting:
        offset = 1000
        for row in conflicting:
            row.tier_order += offset
            row.is_active = False
            row.save(update_fields=["tier_order", "is_active"])
            offset += 1

    # Also temporarily park matched rows whose tier_order needs to change.
    temp_offset = 2000
    for tier_data in DEMO_RANK_TIERS:
        row = existing_by_name.get(tier_data["name"])
        if row is not None and row.tier_order != tier_data["tier_order"]:
            row.tier_order = temp_offset
            row.save(update_fields=["tier_order"])
            temp_offset += 1

    ranks_created = 0
    ranks_updated = 0

    for tier_data in DEMO_RANK_TIERS:
        existing = existing_by_name.get(tier_data["name"])
        if existing is None:
            rank = RankTierConfig(**tier_data)
            rank.full_clean()
            rank.save()
            ranks_created += 1
        else:
            for field, value in tier_data.items():
                setattr(existing, field, value)
            existing.full_clean()
            existing.save()
            ranks_updated += 1

    return {
        "system_config_id": active_config.pk,
        "system_config_created": config_created,
        "ranks_created": ranks_created,
        "ranks_updated": ranks_updated,
        "total_ranks": len(DEMO_RANK_TIERS),
    }
