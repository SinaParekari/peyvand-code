import copy
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import TypedDict

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import QuerySet, Sum
from django.utils import timezone

from Commission.models import (
    CommissionEntry,
    MemberMonthlySnapshot,
    MonthlyCommissionCycle,
)
from Commission.services import (
    _validate_cycle,
    create_commission_entry,
    get_member_personal_volume,
    get_member_team_volume,
)
from Member.models import MemberProfile
from Member.services import (
    _is_active_member,
    _validate_bool,
    _validate_member_profile,
    get_direct_members,
)

from .models import MLMSystemConfig, RankTierConfig

GROUP_BV_MAX_DEPTH = 3


class VolumeSummary(TypedDict, total=False):
    personal_bv: Decimal
    group_bv: Decimal
    qualified_frontline_count: int
    team_volume: Decimal


class RankEvaluation(TypedDict):
    rank: RankTierConfig | None
    rank_id: int | None
    tier_order: int
    name: str
    required_pbv: Decimal
    required_group_bv: Decimal
    required_qualified_frontline: int
    rank_bonus_amount: Decimal
    matching_bonus_eligible: bool
    eligible: bool
    unmet_reasons: list[str]


class RankResult(TypedDict):
    member_id: int
    cycle_id: int
    period: str
    achieved_rank: RankTierConfig | None
    rank_snapshot: dict
    qualified: bool
    unqualified_reason: str
    evaluations: list[RankEvaluation]


#region Helpers
def _validate_non_negative_decimal(value, label: str) -> Decimal:
    if isinstance(value, bool):
        raise ValidationError(f"{label} must be a non-negative Decimal.")
    if not isinstance(value, Decimal):
        try:
            value = Decimal(str(value))
        except (InvalidOperation, ValueError, TypeError):
            raise ValidationError(f"{label} must be a valid Decimal.")
    if not value.is_finite() or value < Decimal("0"):
        raise ValidationError(f"{label} must be a finite non-negative Decimal.")
    return value.quantize(Decimal("0.01"))


def _validate_non_negative_int(value, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise ValidationError(f"{label} must be a non-negative integer.")
    return value


def _serialize_rank_config(rank: RankTierConfig | dict | None) -> dict:
    """Return a JSON-safe, independent snapshot dictionary for a rank tier."""
    if rank is None:
        return {}

    if isinstance(rank, RankTierConfig):
        return {
            "id": rank.pk,
            "tier_order": rank.tier_order,
            "name": rank.name,
            "required_pbv": str(rank.required_pbv.quantize(Decimal("0.01"))),
            "required_group_bv": str(rank.required_group_bv.quantize(Decimal("0.01"))),
            "required_qualified_frontline": rank.required_qualified_frontline,
            "rank_bonus_amount": str(rank.rank_bonus_amount.quantize(Decimal("0.01"))),
            "matching_bonus_eligible": bool(rank.matching_bonus_eligible),
        }

    if isinstance(rank, dict):
        required_pbv = _validate_non_negative_decimal(
            rank.get("required_pbv", Decimal("0.00")),
            "required_pbv",
        )
        required_group_bv = _validate_non_negative_decimal(
            rank.get("required_group_bv", Decimal("0.00")),
            "required_group_bv",
        )
        rank_bonus = _validate_non_negative_decimal(
            rank.get("rank_bonus_amount", Decimal("0.00")),
            "rank_bonus_amount",
        )
        return {
            "id": rank.get("id") or rank.get("rank_id"),
            "tier_order": _validate_non_negative_int(rank.get("tier_order"), "tier_order"),
            "name": str(rank.get("name", "")).strip(),
            "required_pbv": str(required_pbv),
            "required_group_bv": str(required_group_bv),
            "required_qualified_frontline": _validate_non_negative_int(
                rank.get("required_qualified_frontline", 0),
                "required_qualified_frontline",
            ),
            "rank_bonus_amount": str(rank_bonus),
            "matching_bonus_eligible": bool(rank.get("matching_bonus_eligible", False)),
        }

    raise ValidationError("Invalid rank configuration object.")


def _normalize_requirement(req: RankTierConfig | dict) -> dict:
    if isinstance(req, RankTierConfig):
        if req.pk is None:
            raise ValidationError("RankTierConfig must be saved in the database.")
        return {
            "rank": req,
            "rank_id": req.pk,
            "tier_order": req.tier_order,
            "name": req.name,
            "required_pbv": req.required_pbv.quantize(Decimal("0.01")),
            "required_group_bv": req.required_group_bv.quantize(Decimal("0.01")),
            "required_qualified_frontline": req.required_qualified_frontline,
            "rank_bonus_amount": req.rank_bonus_amount.quantize(Decimal("0.01")),
            "matching_bonus_eligible": bool(req.matching_bonus_eligible),
        }

    if isinstance(req, dict):
        name = str(req.get("name", "")).strip()
        if not name:
            raise ValidationError("Rank requirement dict must contain a non-empty 'name'.")
        tier_order = req.get("tier_order")
        if isinstance(tier_order, bool) or not isinstance(tier_order, int) or tier_order < 1:
            raise ValidationError("Rank requirement 'tier_order' must be an integer >= 1.")
        return {
            "rank": None,
            "rank_id": req.get("id") or req.get("rank_id"),
            "tier_order": tier_order,
            "name": name,
            "required_pbv": _validate_non_negative_decimal(
                req.get("required_pbv", Decimal("0.00")),
                f"{name}.required_pbv",
            ),
            "required_group_bv": _validate_non_negative_decimal(
                req.get("required_group_bv", Decimal("0.00")),
                f"{name}.required_group_bv",
            ),
            "required_qualified_frontline": _validate_non_negative_int(
                req.get("required_qualified_frontline", 0),
                f"{name}.required_qualified_frontline",
            ),
            "rank_bonus_amount": _validate_non_negative_decimal(
                req.get("rank_bonus_amount", Decimal("0.00")),
                f"{name}.rank_bonus_amount",
            ),
            "matching_bonus_eligible": bool(req.get("matching_bonus_eligible", False)),
        }

    raise ValidationError(
        "Each rank requirement must be a RankTierConfig instance or dictionary."
    )


def _normalize_volume_summary(
    volume_summary: dict,
    team_volume: Decimal | None = None,
) -> dict:
    if not isinstance(volume_summary, dict):
        raise ValidationError("volume_summary must be a dictionary.")

    personal_bv = _validate_non_negative_decimal(
        volume_summary.get("personal_bv", Decimal("0.00")),
        "personal_bv",
    )
    group_bv = _validate_non_negative_decimal(
        volume_summary.get("group_bv", Decimal("0.00")),
        "group_bv",
    )
    qualified_frontline_count = _validate_non_negative_int(
        volume_summary.get("qualified_frontline_count", 0),
        "qualified_frontline_count",
    )

    if team_volume is not None:
        effective_team_volume = _validate_non_negative_decimal(team_volume, "team_volume")
    elif "team_volume" in volume_summary and volume_summary["team_volume"] is not None:
        effective_team_volume = _validate_non_negative_decimal(
            volume_summary["team_volume"],
            "team_volume",
        )
    else:
        effective_team_volume = group_bv

    return {
        "personal_bv": personal_bv,
        "group_bv": group_bv,
        "qualified_frontline_count": qualified_frontline_count,
        "team_volume": effective_team_volume,
    }


def _resolve_min_monthly_pbv(
    cycle: MonthlyCommissionCycle,
    min_monthly_pbv: Decimal | None = None,
) -> Decimal:
    if min_monthly_pbv is not None:
        return _validate_non_negative_decimal(min_monthly_pbv, "min_monthly_pbv")

    if isinstance(cycle.config_snapshot, dict) and "min_monthly_pbv" in cycle.config_snapshot:
        return _validate_non_negative_decimal(
            cycle.config_snapshot["min_monthly_pbv"],
            "cycle.config_snapshot.min_monthly_pbv",
        )

    active_config = MLMSystemConfig.objects.filter(is_active=True).only("min_monthly_pbv").first()
    if active_config is not None:
        return active_config.min_monthly_pbv.quantize(Decimal("0.01"))

    return Decimal("0.00")


def build_cycle_config_snapshot(active_only: bool = True) -> dict:
    """
    Freeze the current MLMSystemConfig and RankTierConfig records into a
    JSON-safe dictionary suitable for storing in `MonthlyCommissionCycle.config_snapshot`.
    """
    _validate_bool(active_only, "active_only")
    active_config = MLMSystemConfig.objects.filter(is_active=True).first()
    tiers = list(get_rank_requirements(active_only=active_only))

    snapshot = {
        "captured_at": timezone.now().isoformat(),
        "rank_tiers": [_serialize_rank_config(tier) for tier in tiers],
    }

    if active_config is not None:
        snapshot.update({
            "mlm_config_id": active_config.pk,
            "min_monthly_pbv": str(active_config.min_monthly_pbv.quantize(Decimal("0.01"))),
            "min_payout_amount": str(active_config.min_payout_amount.quantize(Decimal("0.01"))),
            "inactivity_threshold_months": active_config.inactivity_threshold_months,
            "matching_bonus_rate": str(active_config.matching_bonus_rate),
            "unilevel_rates": copy.deepcopy(active_config.unilevel_rates),
            "max_tree_depth": active_config.max_tree_depth,
        })

    return snapshot
#endregion


#region RankEngine
def get_rank_requirements(
    active_only: bool = True,
) -> QuerySet[RankTierConfig]:
    """
    Return RankTierConfig records ordered by tier_order ascending.

    Note: `RankTierConfig` has no effective-date fields, so historical cycles
    must read frozen tier requirements from `cycle.config_snapshot["rank_tiers"]`.
    """
    _validate_bool(active_only, "active_only")

    queryset = RankTierConfig.objects.all().order_by("tier_order", "pk")
    if active_only:
        queryset = queryset.filter(is_active=True)

    return queryset


def evaluate_rank_eligibility(
    member: MemberProfile,
    requirements: list[RankTierConfig] | list[dict] | QuerySet[RankTierConfig],
    volume_summary: dict,
    team_volume: Decimal | None = None,
) -> list[RankEvaluation]:
    """
    Evaluate a member against each provided rank requirement tier.

    Uses `team_volume` (if provided) as the group volume metric; otherwise uses
    `volume_summary["team_volume"]` or `volume_summary["group_bv"]`.
    Returns evaluations sorted by `tier_order` ascending.
    """
    member = _validate_member_profile(member, label="member")

    if isinstance(requirements, QuerySet):
        req_list = list(requirements)
    elif isinstance(requirements, (list, tuple)):
        req_list = list(requirements)
    else:
        raise ValidationError(
            "requirements must be a list, tuple, or QuerySet of RankTierConfig or dicts."
        )

    if not req_list:
        raise ValidationError("requirements cannot be empty.")

    volumes = _normalize_volume_summary(volume_summary, team_volume=team_volume)
    normalized_reqs = sorted(
        (_normalize_requirement(req) for req in req_list),
        key=lambda item: item["tier_order"],
    )

    evaluations: list[RankEvaluation] = []
    member_is_active = _is_active_member(member)

    for req in normalized_reqs:
        unmet_reasons: list[str] = []

        if not member_is_active:
            unmet_reasons.append("Member is not approved and active.")

        if volumes["personal_bv"] < req["required_pbv"]:
            unmet_reasons.append(
                f"Personal BV ({volumes['personal_bv']}) is below required ({req['required_pbv']})."
            )

        if volumes["team_volume"] < req["required_group_bv"]:
            unmet_reasons.append(
                f"Group/team BV ({volumes['team_volume']}) is below required ({req['required_group_bv']})."
            )

        if volumes["qualified_frontline_count"] < req["required_qualified_frontline"]:
            unmet_reasons.append(
                f"Qualified frontline count ({volumes['qualified_frontline_count']}) "
                f"is below required ({req['required_qualified_frontline']})."
            )

        evaluations.append({
            "rank": req["rank"],
            "rank_id": req["rank_id"],
            "tier_order": req["tier_order"],
            "name": req["name"],
            "required_pbv": req["required_pbv"],
            "required_group_bv": req["required_group_bv"],
            "required_qualified_frontline": req["required_qualified_frontline"],
            "rank_bonus_amount": req["rank_bonus_amount"],
            "matching_bonus_eligible": req["matching_bonus_eligible"],
            "eligible": len(unmet_reasons) == 0,
            "unmet_reasons": unmet_reasons,
        })

    return evaluations


def calculate_member_rank(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    volume_summary: dict | None = None,
    rank_requirements: list[RankTierConfig] | list[dict] | QuerySet[RankTierConfig] | None = None,
    team_volume: Decimal | None = None,
    min_monthly_pbv: Decimal | None = None,
) -> RankResult:
    """
    Determine a member's highest eligible rank and monthly qualification for `cycle`.

    If `rank_requirements` is omitted, reads frozen tiers from
    `cycle.config_snapshot["rank_tiers"]` when available, otherwise queries
    active `RankTierConfig` rows via `get_rank_requirements()`.

    If `volume_summary` is omitted, computes PBV, depth-3 group BV, and qualified
    frontline count live from `VolumeEngine` and `NetworkEngine`.
    """
    member = _validate_member_profile(member, label="member")
    cycle = _validate_cycle(cycle)
    min_pbv = _resolve_min_monthly_pbv(cycle, min_monthly_pbv=min_monthly_pbv)

    if volume_summary is None:
        personal_bv = get_member_personal_volume(member=member, cycle=cycle)
        group_bv = get_member_team_volume(
            member=member,
            cycle=cycle,
            max_depth=GROUP_BV_MAX_DEPTH,
            include_personal=False,
        )
        qualified_frontline_count = 0
        for frontline in get_direct_members(member=member, active_only=True):
            frontline_pbv = get_member_personal_volume(member=frontline, cycle=cycle)
            if frontline_pbv >= min_pbv:
                qualified_frontline_count += 1

        volumes = _normalize_volume_summary(
            {
                "personal_bv": personal_bv,
                "group_bv": group_bv,
                "qualified_frontline_count": qualified_frontline_count,
            },
            team_volume=team_volume,
        )
    else:
        volumes = _normalize_volume_summary(volume_summary, team_volume=team_volume)

    if rank_requirements is None:
        if (
            isinstance(cycle.config_snapshot, dict)
            and isinstance(cycle.config_snapshot.get("rank_tiers"), list)
            and cycle.config_snapshot["rank_tiers"]
        ):
            effective_requirements = cycle.config_snapshot["rank_tiers"]
        else:
            effective_requirements = list(get_rank_requirements(active_only=True))
    else:
        effective_requirements = rank_requirements

    evaluations = (
        evaluate_rank_eligibility(
            member=member,
            requirements=effective_requirements,
            volume_summary=volumes,
            team_volume=team_volume,
        )
        if effective_requirements
        else []
    )

    achieved_eval = None
    for evaluation in evaluations:
        if evaluation["eligible"]:
            achieved_eval = evaluation

    if achieved_eval is not None:
        achieved_rank = achieved_eval["rank"]
        rank_snapshot = _serialize_rank_config(
            achieved_rank if achieved_rank is not None else achieved_eval
        )
    else:
        achieved_rank = None
        rank_snapshot = {}

    if not _is_active_member(member):
        qualified = False
        unqualified_reason = "Member is not approved and active."
    elif volumes["personal_bv"] < min_pbv:
        qualified = False
        unqualified_reason = (
            f"Personal BV ({volumes['personal_bv']}) is below minimum "
            f"monthly requirement ({min_pbv})."
        )
    else:
        qualified = True
        unqualified_reason = ""

    return {
        "member_id": member.pk,
        "cycle_id": cycle.pk,
        "period": cycle.period,
        "achieved_rank": achieved_rank,
        "rank_snapshot": rank_snapshot,
        "qualified": qualified,
        "unqualified_reason": unqualified_reason,
        "evaluations": evaluations,
    }


@transaction.atomic
def create_rank_snapshot(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    rank_result: dict,
    volume_summary: dict,
    config_snapshot: dict,
) -> MemberMonthlySnapshot:
    """
    Persist an immutable historical `MemberMonthlySnapshot` for `(member, cycle)`.

    Stores deep copies of `rank_snapshot` and `config_snapshot` so future changes
    to `RankTierConfig` or `MLMSystemConfig` never alter historical records.
    """
    member = _validate_member_profile(member, label="member", with_sponsor=True)
    cycle = (
        MonthlyCommissionCycle.objects
        .select_for_update()
        .filter(pk=cycle.pk if isinstance(cycle, MonthlyCommissionCycle) else None)
        .first()
    )
    if cycle is None:
        raise ValidationError("A valid MonthlyCommissionCycle is required.")

    if cycle.status == MonthlyCommissionCycle.Status.COMPLETED:
        raise ValidationError(
            "Cannot create rank snapshots for a COMPLETED commission cycle."
        )

    if not isinstance(rank_result, dict):
        raise ValidationError("rank_result must be a dictionary.")

    if not isinstance(config_snapshot, dict):
        raise ValidationError("config_snapshot must be a dictionary.")

    if MemberMonthlySnapshot.objects.filter(member=member, cycle=cycle).exists():
        raise ValidationError(
            "A monthly snapshot already exists for this member and cycle."
        )

    volumes = _normalize_volume_summary(volume_summary)
    raw_rank_snapshot = rank_result.get("rank_snapshot") or {}
    if not isinstance(raw_rank_snapshot, dict):
        raise ValidationError("rank_result['rank_snapshot'] must be a dictionary.")

    frozen_rank_snapshot = copy.deepcopy(raw_rank_snapshot)
    frozen_rank_snapshot["config_snapshot"] = copy.deepcopy(config_snapshot)

    qualified = bool(rank_result.get("qualified", False))
    unqualified_reason = str(rank_result.get("unqualified_reason", "") or "").strip()
    if not qualified and not unqualified_reason:
        unqualified_reason = "Member did not meet qualification requirements."

    try:
        snapshot = MemberMonthlySnapshot.objects.create(
            member=member,
            cycle=cycle,
            sponsor_snapshot=member.sponsor,
            personal_bv=volumes["personal_bv"],
            group_bv=volumes["group_bv"],
            qualified_frontline_count=volumes["qualified_frontline_count"],
            rank_snapshot=frozen_rank_snapshot,
            qualified=qualified,
            unqualified_reason=unqualified_reason,
        )
    except IntegrityError:
        raise ValidationError(
            "A monthly snapshot already exists for this member and cycle."
        )

    return snapshot


def get_rank_snapshot_data(
    snapshot: MemberMonthlySnapshot,
) -> dict:
    """
    Return self-contained historical rank data strictly from a persisted
    `MemberMonthlySnapshot` without reading live `RankTierConfig` rows.
    """
    if not isinstance(snapshot, MemberMonthlySnapshot) or snapshot.pk is None:
        raise ValidationError("A valid saved MemberMonthlySnapshot is required.")

    try:
        fresh_snapshot = (
            MemberMonthlySnapshot.objects
            .select_related("member", "member__user", "cycle", "sponsor_snapshot")
            .get(pk=snapshot.pk)
        )
    except MemberMonthlySnapshot.DoesNotExist:
        raise ValidationError("MemberMonthlySnapshot does not exist.")

    frozen_rank = (
        copy.deepcopy(fresh_snapshot.rank_snapshot)
        if isinstance(fresh_snapshot.rank_snapshot, dict)
        else {}
    )
    config_snapshot = frozen_rank.pop("config_snapshot", {})

    return {
        "snapshot_id": fresh_snapshot.pk,
        "member_id": fresh_snapshot.member_id,
        "cycle_id": fresh_snapshot.cycle_id,
        "period": fresh_snapshot.cycle.period,
        "cycle_status": fresh_snapshot.cycle.status,
        "sponsor_snapshot_id": fresh_snapshot.sponsor_snapshot_id,
        "sponsor_referral_code": (
            fresh_snapshot.sponsor_snapshot.referral_code
            if fresh_snapshot.sponsor_snapshot_id and fresh_snapshot.sponsor_snapshot
            else None
        ),
        "personal_bv": fresh_snapshot.personal_bv,
        "group_bv": fresh_snapshot.group_bv,
        "qualified_frontline_count": fresh_snapshot.qualified_frontline_count,
        "rank_snapshot": frozen_rank,
        "rank_name": frozen_rank.get("name") or None,
        "tier_order": frozen_rank.get("tier_order"),
        "rank_bonus_amount": frozen_rank.get("rank_bonus_amount"),
        "matching_bonus_eligible": frozen_rank.get("matching_bonus_eligible"),
        "config_snapshot": config_snapshot,
        "qualified": fresh_snapshot.qualified,
        "unqualified_reason": fresh_snapshot.unqualified_reason,
        "created_at": fresh_snapshot.created_at,
    }
#endregion


#region MatchingBonusEngine
DEFAULT_MATCHING_BONUS_RATE = Decimal("0.10")


def _validate_rate(value, label: str = "rate") -> Decimal:
    if isinstance(value, bool):
        raise ValidationError(f"{label} must be a Decimal between 0 and 1.")
    if not isinstance(value, Decimal):
        try:
            value = Decimal(str(value))
        except (InvalidOperation, ValueError, TypeError):
            raise ValidationError(f"{label} must be a valid Decimal.")
    if not value.is_finite() or not Decimal("0") <= value <= Decimal("1"):
        raise ValidationError(f"{label} must be a finite Decimal between 0 and 1.")
    return value


def _resolve_matching_bonus_rate(
    cycle: MonthlyCommissionCycle,
    rate: Decimal | None = None,
) -> Decimal:
    if rate is not None:
        return _validate_rate(rate, "rate")

    if isinstance(cycle.config_snapshot, dict) and "matching_bonus_rate" in cycle.config_snapshot:
        return _validate_rate(
            cycle.config_snapshot["matching_bonus_rate"],
            "cycle.config_snapshot.matching_bonus_rate",
        )

    active_config = (
        MLMSystemConfig.objects
        .filter(is_active=True)
        .only("matching_bonus_rate")
        .first()
    )
    if active_config is not None:
        return _validate_rate(active_config.matching_bonus_rate, "matching_bonus_rate")

    return DEFAULT_MATCHING_BONUS_RATE


def get_direct_members_unilevel_total(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    unilevel_results: list | None = None,
) -> Decimal:
    """
    Sum UNILEVEL commission amounts earned by a member's direct referrals in `cycle`.

    Uses `unilevel_results` if provided (supports dicts or `CommissionEntry`
    objects); otherwise aggregates persisted non-cancelled UNILEVEL entries for `cycle`.
    """
    member = _validate_member_profile(member, label="member")
    cycle = _validate_cycle(cycle)

    direct_ids = set(
        get_direct_members(member=member, active_only=False).values_list("pk", flat=True)
    )
    if not direct_ids:
        return Decimal("0.00")

    if unilevel_results is None:
        total = (
            CommissionEntry.objects
            .filter(
                cycle=cycle,
                member_id__in=direct_ids,
                commission_type=CommissionEntry.CommissionType.UNILEVEL,
            )
            .exclude(status=CommissionEntry.Status.CANCELLED)
            .aggregate(total=Sum("amount"))["total"]
        )
        return (total or Decimal("0.00")).quantize(Decimal("0.01"))

    if not isinstance(unilevel_results, (list, tuple)):
        raise ValidationError("unilevel_results must be a list or tuple.")

    total = Decimal("0.00")
    for item in unilevel_results:
        if isinstance(item, CommissionEntry):
            commission_type = item.commission_type
            item_status = item.status
            item_member_id = item.member_id
            item_cycle_id = item.cycle_id
            raw_amount = item.amount
        elif isinstance(item, dict):
            commission_type = item.get(
                "commission_type",
                CommissionEntry.CommissionType.UNILEVEL,
            )
            item_status = item.get("status")
            raw_member = item.get("member")
            item_member_id = item.get("member_id")
            if item_member_id is None and raw_member is not None:
                item_member_id = (
                    raw_member.pk if isinstance(raw_member, MemberProfile) else raw_member
                )
            item_cycle_id = item.get("cycle_id")
            if item_cycle_id is None and item.get("cycle") is not None:
                raw_cycle = item.get("cycle")
                item_cycle_id = (
                    raw_cycle.pk if isinstance(raw_cycle, MonthlyCommissionCycle) else raw_cycle
                )
            raw_amount = item.get("amount", Decimal("0.00"))
        else:
            raise ValidationError(
                "Each item in unilevel_results must be a dict or CommissionEntry."
            )

        if commission_type != CommissionEntry.CommissionType.UNILEVEL:
            continue
        if item_status == CommissionEntry.Status.CANCELLED:
            continue
        if item_cycle_id is not None and item_cycle_id != cycle.pk:
            continue
        if item_member_id not in direct_ids:
            continue

        total += _validate_non_negative_decimal(raw_amount, "unilevel_results.amount")

    return total.quantize(Decimal("0.01"))


def check_matching_eligibility(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    rank_snapshot: dict,
    personal_volume: Decimal,
    min_monthly_pbv: Decimal | None = None,
) -> dict:
    """
    Evaluate whether `member` is eligible for Matching Bonus in `cycle`.

    Returns `{"eligible": bool, "reason": str, "unmet_reasons": list[str]}`.
    """
    member = _validate_member_profile(member, label="member")
    cycle = _validate_cycle(cycle)

    if not isinstance(rank_snapshot, dict):
        raise ValidationError("rank_snapshot must be a dictionary.")

    pbv = _validate_non_negative_decimal(personal_volume, "personal_volume")
    required_pbv = _resolve_min_monthly_pbv(cycle, min_monthly_pbv=min_monthly_pbv)

    unmet_reasons: list[str] = []

    if not _is_active_member(member):
        unmet_reasons.append("Member is not approved and active.")

    if not bool(rank_snapshot.get("matching_bonus_eligible", False)):
        rank_name = rank_snapshot.get("name") or "No Rank"
        unmet_reasons.append(
            f"Rank '{rank_name}' is not eligible for Matching Bonus."
        )

    if pbv < required_pbv:
        unmet_reasons.append(
            f"Personal BV ({pbv}) is below minimum monthly requirement ({required_pbv})."
        )

    return {
        "eligible": len(unmet_reasons) == 0,
        "reason": "; ".join(unmet_reasons),
        "unmet_reasons": unmet_reasons,
    }


def calculate_matching_bonus(
    direct_members_unilevel_total: Decimal,
    rate: Decimal = DEFAULT_MATCHING_BONUS_RATE,
) -> Decimal:
    """
    Calculate Matching Bonus = Direct Members Unilevel Total * rate.
    """
    base_total = _validate_non_negative_decimal(
        direct_members_unilevel_total,
        "direct_members_unilevel_total",
    )
    bonus_rate = _validate_rate(rate, "rate")

    return (base_total * bonus_rate).quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP,
    )


@transaction.atomic
def generate_matching_bonus_entry(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    amount: Decimal,
    calculation_details: dict,
    rank_snapshot: dict,
    actor=None,
    calculation_base: Decimal | None = None,
    rate: Decimal | None = None,
) -> CommissionEntry | None:
    """
    Create an idempotent `MATCHING_BONUS` CommissionEntry for `(member, cycle)`.

    Returns `None` when `amount == Decimal("0.00")` (since CommissionEntry requires
    positive amounts). Reuses `Commission.services.create_commission_entry`.
    """
    member = _validate_member_profile(member, label="member")
    cycle = _validate_cycle(cycle)

    if not isinstance(calculation_details, dict):
        raise ValidationError("calculation_details must be a dictionary.")

    if not isinstance(rank_snapshot, dict):
        raise ValidationError("rank_snapshot must be a dictionary.")

    bonus_amount = _validate_non_negative_decimal(amount, "amount")
    if bonus_amount == Decimal("0.00"):
        return None

    # Resolve required CommissionEntry fields (`calculation_base` and `rate`).
    if calculation_base is not None:
        resolved_base = _validate_non_negative_decimal(calculation_base, "calculation_base")
    elif "direct_members_unilevel_total" in calculation_details:
        resolved_base = _validate_non_negative_decimal(
            calculation_details["direct_members_unilevel_total"],
            "calculation_details.direct_members_unilevel_total",
        )
    elif "calculation_base" in calculation_details:
        resolved_base = _validate_non_negative_decimal(
            calculation_details["calculation_base"],
            "calculation_details.calculation_base",
        )
    else:
        raise ValidationError(
            "calculation_base is required (pass it directly or inside calculation_details "
            "as 'direct_members_unilevel_total')."
        )

    if rate is not None:
        resolved_rate = _validate_rate(rate, "rate")
    elif "rate" in calculation_details:
        resolved_rate = _validate_rate(calculation_details["rate"], "calculation_details.rate")
    else:
        resolved_rate = _resolve_matching_bonus_rate(cycle)

    expected_amount = calculate_matching_bonus(
        direct_members_unilevel_total=resolved_base,
        rate=resolved_rate,
    )
    if bonus_amount != expected_amount:
        raise ValidationError(
            f"Matching bonus amount ({bonus_amount}) does not match "
            f"calculation_base ({resolved_base}) * rate ({resolved_rate}) = {expected_amount}."
        )

    frozen_rank_snapshot = copy.deepcopy(rank_snapshot)
    frozen_details = copy.deepcopy(calculation_details)
    frozen_details.setdefault("direct_members_unilevel_total", str(resolved_base))
    frozen_details.setdefault("rate", str(resolved_rate))
    if actor is not None and getattr(actor, "pk", None) is not None:
        frozen_details.setdefault("actor_id", str(actor.pk))

    return create_commission_entry(
        member=member,
        cycle=cycle,
        commission_type=CommissionEntry.CommissionType.MATCHING_BONUS,
        amount=bonus_amount,
        calculation_base=resolved_base,
        rate=resolved_rate,
        rank_snapshot=frozen_rank_snapshot,
        calculation_details=frozen_details,
    )
#endregion
