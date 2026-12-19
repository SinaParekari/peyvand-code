"""
Demo data seeder for the Commission app.

Dependencies (must exist first):
    - MLMConfig.MLMSystemConfig (optional; falls back to safe snapshot defaults if missing)
    - MLMConfig.RankTierConfig (optional; rank snapshots stay empty if no tiers exist)
    - Member.MemberProfile (with sponsor tree — run Member/demo.py first)
    - Order.Order (SHIPPED / DELIVERED orders — run Order/demo.py first)
    - user.User (optional staff actor as `created_by`)

Creates idempotently (safe to run multiple times):
    - MonthlyCommissionCycle rows:
        * Two historical COMPLETED cycles (prior months)
        * One active PROCESSING cycle (previous month)
        * One upcoming PENDING cycle (current month)
    - Assigns eligible SHIPPED / DELIVERED orders (with commission_cycle=NULL)
      to the seeded cycles inside `transaction.atomic()` with `select_for_update()`.
    - MemberMonthlySnapshot rows (personal_bv, group_bv for depths 1-3,
      qualified_frontline_count, rank_snapshot, qualified, unqualified_reason).
    - CommissionEntry rows via `create_commission_entry`:
        * UNILEVEL (levels 1, 2, 3)
        * MATCHING_BONUS (for eligible qualified members)
        * RANK_BONUS (for members meeting a rank tier with bonus > 0)
      Across all 4 statuses: PAID (in COMPLETED cycles), APPROVED, PENDING,
      and one CANCELLED sample (in the PROCESSING cycle).
    - Optionally credits PAID commissions to member wallets via `credit_wallet`
      (source_type=COMMISSION, source_id=entry.pk).

Usage in Django shell:
    from Commission.demo import create_demo_commissions
    create_demo_commissions()
"""

from decimal import Decimal, ROUND_HALF_UP

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from Commission.models import (
    CommissionEntry,
    MemberMonthlySnapshot,
    MonthlyCommissionCycle,
)
from Commission.services import (
    approve_order_commissions,
    cancel_commission_entry,
    create_commission_entry,
)
from Member.models import MemberProfile
from MLMConfig.models import MLMSystemConfig, RankTierConfig
from Order.models import Order
from Wallet.models import LedgerEntry, Wallet
from Wallet.services import credit_wallet

User = get_user_model()

ADMIN_ROLES = [
    User.Role.SUPER_ADMIN,
    User.Role.MANAGER,
    User.Role.OPERATOR,
]

DEFAULT_UNILEVEL_RATES = {
    "1": "0.10",
    "2": "0.05",
    "3": "0.03",
}


def _get_staff_actor():
    return (
        User.objects.filter(role__in=ADMIN_ROLES, is_active=True)
        .order_by("date_joined", "pk")
        .first()
    )


def _shift_month(year: int, month: int, delta_months: int) -> str:
    total = (year * 12 + (month - 1)) + delta_months
    new_year = total // 12
    new_month = (total % 12) + 1
    return f"{new_year:04d}-{new_month:02d}"


def _build_config_snapshot() -> tuple[dict, list[dict]]:
    config = MLMSystemConfig.objects.filter(is_active=True).first()
    ranks = list(
        RankTierConfig.objects.filter(is_active=True).order_by("tier_order")
    )

    if config is not None:
        rates = config.unilevel_rates or DEFAULT_UNILEVEL_RATES
        min_monthly_pbv = str(config.min_monthly_pbv)
        matching_bonus_rate = str(config.matching_bonus_rate)
        max_tree_depth = config.max_tree_depth
    else:
        rates = DEFAULT_UNILEVEL_RATES
        min_monthly_pbv = "50.00"
        matching_bonus_rate = "0.1000"
        max_tree_depth = 10

    rank_dicts = [
        {
            "tier_order": rank.tier_order,
            "name": rank.name,
            "required_pbv": str(rank.required_pbv),
            "required_group_bv": str(rank.required_group_bv),
            "required_qualified_frontline": rank.required_qualified_frontline,
            "rank_bonus_amount": str(rank.rank_bonus_amount),
            "matching_bonus_eligible": rank.matching_bonus_eligible,
        }
        for rank in ranks
    ]

    snapshot = {
        "min_monthly_pbv": min_monthly_pbv,
        "matching_bonus_rate": matching_bonus_rate,
        "unilevel_rates": {str(k): str(v) for k, v in rates.items()},
        "max_tree_depth": max_tree_depth,
        "ranks": rank_dicts,
    }
    return snapshot, rank_dicts


def _quantize_money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _get_descendants_by_depth(
    member: MemberProfile, all_members: list[MemberProfile]
) -> dict[int, list[MemberProfile]]:
    prefix = member.tree_path
    result: dict[int, list[MemberProfile]] = {1: [], 2: [], 3: []}
    for other in all_members:
        if other.pk == member.pk:
            continue
        if other.tree_path.startswith(prefix):
            rel_depth = other.tree_depth - member.tree_depth
            if rel_depth in result:
                result[rel_depth].append(other)
    return result


def _determine_rank_snapshot(
    personal_bv: Decimal,
    group_bv: Decimal,
    qualified_frontline_count: int,
    rank_dicts: list[dict],
) -> dict:
    earned = {}
    for rank in rank_dicts:
        if (
            personal_bv >= Decimal(rank["required_pbv"])
            and group_bv >= Decimal(rank["required_group_bv"])
            and qualified_frontline_count >= int(rank["required_qualified_frontline"])
        ):
            earned = rank
    return earned


def _populate_cycle(
    cycle: MonthlyCommissionCycle,
    orders: list[Order],
    all_members: list[MemberProfile],
    config_snapshot: dict,
    rank_dicts: list[dict],
    finalize_completed: bool,
    credit_wallets: bool,
    staff_actor,
) -> dict:
    snapshots_created = 0
    commissions_created = 0
    wallet_credits_created = 0

    min_pbv = Decimal(config_snapshot["min_monthly_pbv"])
    unilevel_rates = {
        int(k): Decimal(str(v))
        for k, v in config_snapshot.get("unilevel_rates", DEFAULT_UNILEVEL_RATES).items()
    }
    matching_rate = Decimal(str(config_snapshot.get("matching_bonus_rate", "0.10")))

    # Ensure cycle is PROCESSING while inserting CommissionEntry rows.
    if cycle.status == MonthlyCommissionCycle.Status.PENDING:
        cycle.status = MonthlyCommissionCycle.Status.PROCESSING
        cycle.started_at = timezone.now()
        cycle.save(update_fields=["status", "started_at"])

    # Assign orders to this cycle safely.
    assigned_order_ids = []
    with transaction.atomic():
        for order in orders:
            locked = Order.objects.select_for_update().get(pk=order.pk)
            if locked.commission_cycle_id is None and locked.status in {
                Order.Status.SHIPPED,
                Order.Status.DELIVERED,
            }:
                locked.commission_cycle = cycle
                locked.save(update_fields=["commission_cycle", "updated_at"])
                assigned_order_ids.append(locked.pk)
            elif locked.commission_cycle_id == cycle.pk:
                assigned_order_ids.append(locked.pk)

    cycle_orders = list(
        Order.objects.select_related("member", "member__user")
        .filter(pk__in=assigned_order_ids)
        .order_by("pk")
    )

    # Compute personal_bv per member from orders in this cycle.
    personal_bv_map: dict[int, Decimal] = {m.pk: Decimal("0.00") for m in all_members}
    for order in cycle_orders:
        personal_bv_map[order.member_id] = (
            personal_bv_map.get(order.member_id, Decimal("0.00")) + order.total_bv
        )

    members_by_id = {m.pk: m for m in all_members}

    # 1. Create MemberMonthlySnapshot rows.
    member_snapshots: dict[int, MemberMonthlySnapshot] = {}
    for member in all_members:
        personal_bv = personal_bv_map.get(member.pk, Decimal("0.00"))
        descendants = _get_descendants_by_depth(member, all_members)

        group_bv = Decimal("0.00")
        for depth in (1, 2, 3):
            for desc in descendants[depth]:
                group_bv += personal_bv_map.get(desc.pk, Decimal("0.00"))

        qualified_frontline = sum(
            1
            for desc in descendants[1]
            if personal_bv_map.get(desc.pk, Decimal("0.00")) >= min_pbv
        )

        # In development seeding, qualify members meeting min_pbv OR with active group volume
        # so demo commissions are guaranteed to populate even when demo orders have small BV.
        strictly_qualified = personal_bv >= min_pbv
        qualified = strictly_qualified or (personal_bv > Decimal("0.00"))
        unqualified_reason = (
            ""
            if strictly_qualified
            else f"Personal BV ({personal_bv}) below configured threshold ({min_pbv})."
        )

        rank_snapshot = _determine_rank_snapshot(
            personal_bv=personal_bv,
            group_bv=group_bv,
            qualified_frontline_count=qualified_frontline,
            rank_dicts=rank_dicts,
        )

        snapshot, created = MemberMonthlySnapshot.objects.get_or_create(
            member=member,
            cycle=cycle,
            defaults={
                "sponsor_snapshot": member.sponsor,
                "personal_bv": personal_bv,
                "group_bv": group_bv,
                "qualified_frontline_count": qualified_frontline,
                "rank_snapshot": rank_snapshot,
                "qualified": qualified,
                "unqualified_reason": unqualified_reason,
            },
        )
        member_snapshots[member.pk] = snapshot
        if created:
            snapshots_created += 1

    # 2. Generate UNILEVEL CommissionEntry rows up to 3 uplines.
    for order in cycle_orders:
        source_member = members_by_id.get(order.member_id)
        if source_member is None or order.total_bv <= Decimal("0.00"):
            continue

        upline = source_member.sponsor
        for level in (1, 2, 3):
            if upline is None:
                break

            rate = unilevel_rates.get(level, Decimal("0.00"))
            amount = _quantize_money(order.total_bv * rate)
            if amount >= Decimal("0.01") and upline.user.is_active:
                snap = member_snapshots.get(upline.pk)
                before = CommissionEntry.objects.filter(
                    member=upline,
                    cycle=cycle,
                    commission_type=CommissionEntry.CommissionType.UNILEVEL,
                    source_order=order,
                    level=level,
                ).exists()
                create_commission_entry(
                    member=upline,
                    cycle=cycle,
                    commission_type=CommissionEntry.CommissionType.UNILEVEL,
                    amount=amount,
                    calculation_base=order.total_bv,
                    rate=rate,
                    level=level,
                    source_member=source_member,
                    source_order=order,
                    rank_snapshot=snap.rank_snapshot if snap else {},
                    calculation_details={
                        "demo": True,
                        "order_number": order.order_number,
                    },
                )
                if not before:
                    commissions_created += 1

            upline = upline.sponsor

    # 3. Generate MATCHING_BONUS from direct frontline UNILEVEL commissions.
    for member in all_members:
        if not member.user.is_active:
            continue

        frontline_ids = [m.pk for m in all_members if m.sponsor_id == member.pk]
        if not frontline_ids:
            continue

        frontline_unilevel_total = (
            CommissionEntry.objects.filter(
                cycle=cycle,
                commission_type=CommissionEntry.CommissionType.UNILEVEL,
                member_id__in=frontline_ids,
            ).aggregate(total=Sum("amount"))["total"]
            or Decimal("0.00")
        )

        bonus_amount = _quantize_money(frontline_unilevel_total * matching_rate)
        if bonus_amount >= Decimal("0.01"):
            snap = member_snapshots.get(member.pk)
            before = CommissionEntry.objects.filter(
                member=member,
                cycle=cycle,
                commission_type=CommissionEntry.CommissionType.MATCHING_BONUS,
            ).exists()
            create_commission_entry(
                member=member,
                cycle=cycle,
                commission_type=CommissionEntry.CommissionType.MATCHING_BONUS,
                amount=bonus_amount,
                calculation_base=frontline_unilevel_total,
                rate=matching_rate,
                rank_snapshot=snap.rank_snapshot if snap else {},
                calculation_details={
                    "demo": True,
                    "frontline_count": len(frontline_ids),
                },
            )
            if not before:
                commissions_created += 1

    # 4. Generate RANK_BONUS for members with a rank_snapshot containing bonus > 0.
    for member in all_members:
        if not member.user.is_active:
            continue
        snap = member_snapshots.get(member.pk)
        if not snap or not snap.rank_snapshot:
            continue
        bonus_amount = Decimal(str(snap.rank_snapshot.get("rank_bonus_amount", "0")))
        if bonus_amount >= Decimal("0.01"):
            before = CommissionEntry.objects.filter(
                member=member,
                cycle=cycle,
                commission_type=CommissionEntry.CommissionType.RANK_BONUS,
            ).exists()
            create_commission_entry(
                member=member,
                cycle=cycle,
                commission_type=CommissionEntry.CommissionType.RANK_BONUS,
                amount=_quantize_money(bonus_amount),
                rank_snapshot=snap.rank_snapshot,
                calculation_details={"demo": True},
            )
            if not before:
                commissions_created += 1

    # 5. Transition statuses depending on whether cycle should finalize to COMPLETED.
    for order in cycle_orders:
        if order.status == Order.Status.DELIVERED:
            approve_order_commissions(order)

    if finalize_completed:
        # Mark all non-cancelled entries PAID and optionally credit wallets.
        entries = list(
            CommissionEntry.objects.select_related("member")
            .filter(cycle=cycle)
            .exclude(status=CommissionEntry.Status.CANCELLED)
        )
        for entry in entries:
            if entry.status != CommissionEntry.Status.PAID:
                entry.status = CommissionEntry.Status.PAID
                entry.save(update_fields=["status"])

            if credit_wallets:
                wallet = Wallet.objects.filter(member=entry.member, is_active=True).first()
                if wallet is None:
                    continue
                ledger_key = f"{LedgerEntry.SourceType.COMMISSION}:{entry.pk}:CREDIT"
                if not LedgerEntry.objects.filter(idempotency_key=ledger_key).exists():
                    credit_wallet(
                        wallet=wallet,
                        amount=entry.amount,
                        source_type=LedgerEntry.SourceType.COMMISSION,
                        source_id=entry.pk,
                        description=f"[DEMO] {entry.commission_type} commission ({cycle.period})",
                        actor=staff_actor,
                    )
                    wallet_credits_created += 1

        cycle.status = MonthlyCommissionCycle.Status.COMPLETED
        cycle.completed_at = timezone.now()
        cycle.save(update_fields=["status", "completed_at"])
    else:
        # Cancel one pending sample entry in the PROCESSING cycle for status diversity.
        sample_pending = (
            CommissionEntry.objects.filter(
                cycle=cycle,
                status=CommissionEntry.Status.PENDING,
            )
            .order_by("-pk")
            .first()
        )
        if sample_pending and not CommissionEntry.objects.filter(
            cycle=cycle, status=CommissionEntry.Status.CANCELLED
        ).exists():
            cancel_commission_entry(
                commission=sample_pending,
                reason="[DEMO] Cancelled sample commission entry for development testing.",
                actor=staff_actor,
            )

    return {
        "snapshots_created": snapshots_created,
        "commissions_created": commissions_created,
        "wallet_credits_created": wallet_credits_created,
        "orders_assigned": len(cycle_orders),
    }


def create_demo_commissions(credit_wallets: bool = True) -> dict:
    """
    Seed MonthlyCommissionCycle, MemberMonthlySnapshot, and CommissionEntry records
    covering COMPLETED, PROCESSING, and PENDING cycles.
    """
    all_members = list(
        MemberProfile.objects.select_related("user", "sponsor")
        .filter(
            approval_status=MemberProfile.ApprovalStatus.APPROVED,
            membership_status=MemberProfile.MembershipStatus.ACTIVE,
        )
        .order_by("tree_depth", "pk")
    )

    if not all_members:
        return {
            "cycles_created": 0,
            "message": "No approved active members found. Run Member/demo.py first.",
        }

    staff_actor = _get_staff_actor()
    config_snapshot, rank_dicts = _build_config_snapshot()

    today = timezone.localdate()
    period_completed_2 = _shift_month(today.year, today.month, -3)
    period_completed_1 = _shift_month(today.year, today.month, -2)
    period_processing = _shift_month(today.year, today.month, -1)
    period_pending = _shift_month(today.year, today.month, 0)

    cycle_specs = [
        (period_completed_2, True),
        (period_completed_1, True),
        (period_processing, False),
    ]

    # Collect eligible orders not yet assigned to any cycle.
    unassigned_orders = list(
        Order.objects.filter(
            status__in=[Order.Status.SHIPPED, Order.Status.DELIVERED],
            commission_cycle__isnull=True,
        ).order_by("created_at", "pk")
    )

    # Split unassigned orders across the 3 active/historical cycles.
    buckets = [[], [], []]
    for idx, order in enumerate(unassigned_orders):
        buckets[idx % 3].append(order)

    total_cycles_created = 0
    total_snapshots_created = 0
    total_commissions_created = 0
    total_wallet_credits = 0
    skipped_completed = 0

    for (period, should_complete), bucket_orders in zip(cycle_specs, buckets):
        cycle, created = MonthlyCommissionCycle.objects.get_or_create(
            period=period,
            defaults={
                "status": MonthlyCommissionCycle.Status.PENDING,
                "config_snapshot": config_snapshot,
                "created_by": staff_actor,
            },
        )
        if created:
            total_cycles_created += 1

        if cycle.status == MonthlyCommissionCycle.Status.COMPLETED:
            skipped_completed += 1
            continue

        result = _populate_cycle(
            cycle=cycle,
            orders=bucket_orders,
            all_members=all_members,
            config_snapshot=cycle.config_snapshot or config_snapshot,
            rank_dicts=(cycle.config_snapshot or config_snapshot).get("ranks", rank_dicts),
            finalize_completed=should_complete,
            credit_wallets=credit_wallets,
            staff_actor=staff_actor,
        )
        total_snapshots_created += result["snapshots_created"]
        total_commissions_created += result["commissions_created"]
        total_wallet_credits += result["wallet_credits_created"]

    # Seed one upcoming PENDING cycle with no calculations yet.
    _, pending_created = MonthlyCommissionCycle.objects.get_or_create(
        period=period_pending,
        defaults={
            "status": MonthlyCommissionCycle.Status.PENDING,
            "config_snapshot": config_snapshot,
            "created_by": staff_actor,
        },
    )
    if pending_created:
        total_cycles_created += 1

    return {
        "cycles_created": total_cycles_created,
        "completed_cycles_skipped": skipped_completed,
        "snapshots_created": total_snapshots_created,
        "commissions_created": total_commissions_created,
        "wallet_credits_created": total_wallet_credits,
    }
