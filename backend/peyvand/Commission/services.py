import calendar
import copy
import logging
import re
from datetime import date, datetime, time
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from django.core.exceptions import ValidationError
from django.db import transaction, IntegrityError
from django.db.models import Q, QuerySet, Sum, Count
from django.utils import timezone

from Commission.models import MonthlyCommissionCycle, CommissionEntry
from Member.models import MemberProfile
from Member.services import (
    MAX_TREE_DEPTH,
    _validate_bool,
    _validate_member_profile,
    _validate_non_negative_int,
    get_downline_members,
)
from MLMConfig.models import MLMSystemConfig
from Order.models import Order

DEFAULT_ELIGIBLE_ORDER_STATUSES = [
    Order.Status.SHIPPED,
    Order.Status.DELIVERED,
]

from django.contrib.auth import get_user_model

User = get_user_model()
logger = logging.getLogger(__name__)


def _clean_reason(reason: str | None) -> str:
    if not reason:
        return "-"
    return " ".join(str(reason).split())[:120]



def generate_commission_idempotency_key(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    commission_type: str,
    source_order: Order | None = None,
    level: int | None = None,
) -> str:

    if commission_type == CommissionEntry.CommissionType.UNILEVEL:
        if source_order is None or level is None:
            raise ValidationError(
                "UNILEVEL commission requires source_order and level."
            )

        return (
            f"commission:{cycle.pk}:{member.pk}:"
            f"UNILEVEL:{source_order.pk}:{level}"
        )

    if commission_type in {
        CommissionEntry.CommissionType.MATCHING_BONUS,
        CommissionEntry.CommissionType.RANK_BONUS,
    }:
        return (
            f"COM:{cycle.pk}:{member.pk}:"
            f"{commission_type}"
        )

    raise ValidationError("Invalid commission type.")

def validate_commission_entry(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    commission_type: str,
    amount: Decimal,
    calculation_base: Decimal | None = None,
    rate: Decimal | None = None,
    level: int | None = None,
    source_member: MemberProfile | None = None,
    source_order: Order | None = None,
    rank_snapshot: dict | None = None,
    calculation_details: dict | None = None,
) -> None:

    # Validate member
    if not isinstance(member, MemberProfile) or member.pk is None or not member.user.is_active:
        raise ValidationError("A valid member is required.")

    # Validate cycle
    if not isinstance(cycle, MonthlyCommissionCycle) or cycle.pk is None:
        raise ValidationError("A valid commission cycle is required.")

    if cycle.status != MonthlyCommissionCycle.Status.PROCESSING:
        raise ValidationError(
            "Commission entries can only be created "
            "while the cycle is PROCESSING."
        )

    # Validate commission type
    if commission_type not in CommissionEntry.CommissionType.values:
        raise ValidationError("Invalid commission type.")

    # Validate amount
    if (
        not isinstance(amount, Decimal)
        or not amount.is_finite()
        or amount <= Decimal("0")
    ):
        raise ValidationError(
            "Commission amount must be a finite positive Decimal."
        )

    # Validate optional calculation base
    if calculation_base is not None:
        if (
            not isinstance(calculation_base, Decimal)
            or not calculation_base.is_finite()
            or calculation_base < Decimal("0")
        ):
            raise ValidationError(
                "Calculation base must be a finite non-negative Decimal."
            )

    # Validate optional rate
    if rate is not None:
        if (
            not isinstance(rate, Decimal)
            or not rate.is_finite()
            or not Decimal("0") <= rate <= Decimal("1")
        ):
            raise ValidationError(
                "Rate must be a Decimal between 0 and 1."
            )

    # Validate JSON fields
    if rank_snapshot is not None and not isinstance(rank_snapshot, dict):
        raise ValidationError("rank_snapshot must be a dictionary.")

    if (
        calculation_details is not None
        and not isinstance(calculation_details, dict)
    ):
        raise ValidationError(
            "calculation_details must be a dictionary."
        )

    # Validate UNILEVEL
    if commission_type == CommissionEntry.CommissionType.UNILEVEL:

        if source_order is None:
            raise ValidationError(
                "UNILEVEL commission requires a source_order."
            )

        if source_member is None:
            raise ValidationError(
                "UNILEVEL commission requires a source_member."
            )

        if calculation_base is None:
            raise ValidationError(
                "UNILEVEL commission requires a calculation_base."
            )

        if rate is None:
            raise ValidationError(
                "UNILEVEL commission requires a rate."
            )

        if level not in {1, 2, 3}:
            raise ValidationError(
                "UNILEVEL commission level must be 1, 2, or 3."
            )

        if source_order.pk is None or source_order.commission_cycle_id != cycle.pk:
            raise ValidationError(
                "Source order must belong to the specified commission cycle."
            )

        if source_order.member_id != source_member.pk:
            raise ValidationError(
                "Source member must be the member who owns the source order."
            )

    # Validate MATCHING_BONUS
    elif commission_type == CommissionEntry.CommissionType.MATCHING_BONUS:

        if calculation_base is None:
            raise ValidationError(
                "MATCHING_BONUS requires a calculation_base."
            )

        if rate is None:
            raise ValidationError(
                "MATCHING_BONUS requires a rate."
            )

        if any(value is not None for value in (
            level,
            source_order,
            source_member,
        )):
            raise ValidationError(
                "MATCHING_BONUS cannot have level, source_order, "
                "or source_member."
            )

    # Validate RANK_BONUS
    elif commission_type == CommissionEntry.CommissionType.RANK_BONUS:

        if not rank_snapshot:
            raise ValidationError(
                "RANK_BONUS requires a non-empty rank_snapshot."
            )

        if any(value is not None for value in (
            level,
            source_order,
            source_member,
        )):
            raise ValidationError(
                "RANK_BONUS cannot have level, source_order, "
                "or source_member."
            )

@transaction.atomic
def create_commission_entry(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    commission_type: str,
    amount: Decimal,
    calculation_base: Decimal | None = None,
    rate: Decimal | None = None,
    level: int | None = None,
    source_member: MemberProfile | None = None,
    source_order: Order | None = None,
    rank_snapshot: dict | None = None,
    calculation_details: dict | None = None,
    idempotency_key: str | None = None,
) -> CommissionEntry:

    validate_commission_entry(
        member=member,
        cycle=cycle,
        commission_type=commission_type,
        amount=amount,
        calculation_base=calculation_base,
        rate=rate,
        level=level,
        source_member=source_member,
        source_order=source_order,
        rank_snapshot=rank_snapshot,
        calculation_details=calculation_details,
    )

    if idempotency_key is None:
        idempotency_key = generate_commission_idempotency_key(
            member=member,
            cycle=cycle,
            commission_type=commission_type,
            source_order=source_order,
            level=level,
        )

    existing_entry = CommissionEntry.objects.filter(
        idempotency_key=idempotency_key
    ).first()

    if existing_entry:
        return existing_entry

    try:
        return CommissionEntry.objects.create(
            member=member,
            cycle=cycle,
            commission_type=commission_type,
            amount=amount,
            calculation_base=calculation_base,
            rate=rate,
            level=level,
            source_member=source_member,
            source_order=source_order,
            rank_snapshot=rank_snapshot or {},
            calculation_details=calculation_details or {},
            idempotency_key=idempotency_key,
        )

    except IntegrityError:
        existing_entry = CommissionEntry.objects.filter(
            idempotency_key=idempotency_key
        ).first()

        if existing_entry:
            return existing_entry

        raise

def get_member_commissions(
        member: MemberProfile,
        cycle: MonthlyCommissionCycle | None = None,
        commission_type: str | None = None,
        date_from: date | None = None,
        date_to: date | None = None,
        limit: int | None = None,
        offset: int = 0,
) -> QuerySet[CommissionEntry]:

    if not isinstance(member, MemberProfile) or member.pk is None:
        raise ValidationError("A valid member is required.")

    if cycle is not None:
        if not isinstance(cycle, MonthlyCommissionCycle) or cycle.pk is None:
            raise ValidationError("A valid commission cycle is required.")

    if commission_type is not None:
        if commission_type not in CommissionEntry.CommissionType.values:
            raise ValidationError("Invalid commission type.")

    if date_from is not None and date_to is not None:
        if date_from > date_to:
            raise ValidationError(
                "date_from cannot be later than date_to."
            )

    if offset < 0:
        raise ValidationError("Offset cannot be negative.")

    if limit is not None and limit < 0:
        raise ValidationError("Limit cannot be negative.")

    commissions = CommissionEntry.objects.filter(
        member=member
    )

    if cycle is not None:
        commissions = commissions.filter(cycle=cycle)

    if commission_type is not None:
        commissions = commissions.filter(
            commission_type=commission_type
        )

    if date_from is not None:
        commissions = commissions.filter(
            created_at__date__gte=date_from
        )

    if date_to is not None:
        commissions = commissions.filter(
            created_at__date__lte=date_to
        )

    commissions = commissions.order_by(
        "-created_at",
        "-id",
    )

    if limit is not None:
        commissions = commissions[offset:offset + limit]
    elif offset:
        commissions = commissions[offset:]

    return commissions

def get_cycle_commission_summary(
    cycle: MonthlyCommissionCycle,
    member: MemberProfile | None = None,
) -> dict:

    if not isinstance(cycle, MonthlyCommissionCycle) or cycle.pk is None:
        raise ValidationError("A valid commission cycle is required.")

    if member is not None:
        if not isinstance(member, MemberProfile) or member.pk is None:
            raise ValidationError("A valid member is required.")

    commissions = CommissionEntry.objects.filter(
        cycle=cycle
    )

    if member is not None:
        commissions = commissions.filter(member=member)

    total_data = commissions.aggregate(
        total_amount=Sum("amount"),
        total_entries=Count("id"),
    )

    by_type = {}

    for commission_type, _ in CommissionEntry.CommissionType.choices:
        result = commissions.filter(
            commission_type=commission_type
        ).aggregate(
            total=Sum("amount")
        )

        by_type[commission_type] = (
            result["total"] or Decimal("0.00")
        )

    by_status = {}

    for status, _ in CommissionEntry.Status.choices:
        result = commissions.filter(
            status=status
        ).aggregate(
            total=Sum("amount")
        )

        by_status[status] = (
            result["total"] or Decimal("0.00")
        )

    return {
        "cycle_id": cycle.pk,
        "period": cycle.period,
        "member_id": member.pk if member else None,
        "total_amount": (
            total_data["total_amount"] or Decimal("0.00")
        ),
        "total_entries": total_data["total_entries"],
        "by_type": by_type,
        "by_status": by_status,
    }

def calculate_member_total_commission(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    commission_types: list[str] | None = None,
) -> Decimal:

    if not isinstance(member, MemberProfile) or member.pk is None:
        raise ValidationError("A valid member is required.")

    if not isinstance(cycle, MonthlyCommissionCycle) or cycle.pk is None:
        raise ValidationError("A valid commission cycle is required.")

    if commission_types is not None:
        if not isinstance(commission_types, list):
            raise ValidationError(
                "commission_types must be a list."
            )

        invalid_types = set(commission_types) - set(
            CommissionEntry.CommissionType.values
        )

        if invalid_types:
            raise ValidationError(
                f"Invalid commission types: {', '.join(invalid_types)}"
            )

    commissions = CommissionEntry.objects.filter(
        member=member,
        cycle=cycle,
        status__in=[
            CommissionEntry.Status.APPROVED,
            CommissionEntry.Status.PAID,
        ],
    )

    if commission_types is not None:
        commissions = commissions.filter(
            commission_type__in=commission_types
        )

    total = commissions.aggregate(
        total=Sum("amount")
    )["total"]

    return total or Decimal("0.00")

from django.core.exceptions import ValidationError
from django.db import transaction

from Commission.models import (
    CommissionEntry,
    MemberMonthlySnapshot,
    MonthlyCommissionCycle,
)
from Order.models import Order
from Wallet.models import LedgerEntry
from Wallet.services import credit_wallet, get_member_wallet


@transaction.atomic
def approve_order_commissions(order: Order) -> int:
    if not isinstance(order, Order) or order.pk is None:
        raise ValidationError("A valid order is required.")

    if order.status != Order.Status.DELIVERED:
        raise ValidationError(
            "Order must be DELIVERED before approving its commissions."
        )

    if order.commission_cycle_id is None:
        return 0

    # Lock the commission cycle
    cycle = MonthlyCommissionCycle.objects.select_for_update().get(
        pk=order.commission_cycle_id
    )

    # Only approve commissions in Processing
    if cycle.status != MonthlyCommissionCycle.Status.PROCESSING:
        raise ValidationError(
            "Commissions can only be approved during cycle processing."
        )

    # Lock eligible commission entries
    commissions = list(
        CommissionEntry.objects.select_for_update().filter(
            source_order=order,
            cycle=cycle,
            commission_type=CommissionEntry.CommissionType.UNILEVEL,
            status=CommissionEntry.Status.PENDING,
        )
    )

    if not commissions:
        return 0

    updated_count = CommissionEntry.objects.filter(
        pk__in=[commission.pk for commission in commissions]
    ).update(
        status=CommissionEntry.Status.APPROVED
    )

    logger.info(
        "commission.order_approved order_id=%s cycle_id=%s count=%s",
        order.pk,
        cycle.pk,
        updated_count,
    )

    return updated_count



@transaction.atomic
def cancel_commission_entry(
    commission: CommissionEntry,
    reason: str,
    actor: User | None = None,
) -> CommissionEntry:

    if not isinstance(commission, CommissionEntry) or commission.pk is None:
        raise ValidationError("A valid commission entry is required.")

    reason = reason.strip() if isinstance(reason, str) else ""

    if not reason:
        raise ValidationError("Cancellation reason is required.")

    commission = CommissionEntry.objects.select_for_update().get(
        pk=commission.pk
    )

    if commission.status == CommissionEntry.Status.CANCELLED:
        return commission

    if commission.status == CommissionEntry.Status.PAID:
        raise ValidationError(
            "Paid commissions cannot be cancelled."
        )

    if commission.status not in {
        CommissionEntry.Status.PENDING,
        CommissionEntry.Status.APPROVED,
    }:
        raise ValidationError(
            "This commission cannot be cancelled."
        )

    commission.status = CommissionEntry.Status.CANCELLED

    commission.save(update_fields=["status"])

    logger.warning(
        "commission.cancelled entry_id=%s member_id=%s cycle_id=%s "
        "actor_id=%s reason=%r",
        commission.pk,
        commission.member_id,
        commission.cycle_id,
        getattr(actor, "pk", None),
        _clean_reason(reason),
    )

    return commission


def get_member_overall_commission_summary(
    member: MemberProfile,
) -> dict:
    """
    Aggregate a member's commission entries across all cycles, matching
    the response shape of `get_cycle_commission_summary`.
    """
    if not isinstance(member, MemberProfile) or member.pk is None:
        raise ValidationError("A valid member is required.")

    commissions = CommissionEntry.objects.filter(member=member)

    total_data = commissions.aggregate(
        total_amount=Sum("amount"),
        total_entries=Count("id"),
    )

    by_type = {}
    for commission_type, _ in CommissionEntry.CommissionType.choices:
        result = commissions.filter(
            commission_type=commission_type
        ).aggregate(total=Sum("amount"))
        by_type[commission_type] = result["total"] or Decimal("0.00")

    by_status = {}
    for status_value, _ in CommissionEntry.Status.choices:
        result = commissions.filter(
            status=status_value
        ).aggregate(total=Sum("amount"))
        by_status[status_value] = result["total"] or Decimal("0.00")

    payable_total = commissions.filter(
        status__in=[
            CommissionEntry.Status.APPROVED,
            CommissionEntry.Status.PAID,
        ]
    ).aggregate(total=Sum("amount"))["total"] or Decimal("0.00")

    return {
        "cycle_id": None,
        "period": None,
        "member_id": member.pk,
        "total_amount": total_data["total_amount"] or Decimal("0.00"),
        "total_entries": total_data["total_entries"],
        "payable_total": payable_total,
        "by_type": by_type,
        "by_status": by_status,
    }


def get_member_snapshots(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle | None = None,
) -> QuerySet[MemberMonthlySnapshot]:
    """
    Return a member's historical monthly snapshots ordered by newest period first.
    """
    if not isinstance(member, MemberProfile) or member.pk is None:
        raise ValidationError("A valid member is required.")

    if cycle is not None:
        if not isinstance(cycle, MonthlyCommissionCycle) or cycle.pk is None:
            raise ValidationError("A valid commission cycle is required.")

    queryset = (
        MemberMonthlySnapshot.objects
        .filter(member=member)
        .select_related("cycle", "sponsor_snapshot__user")
    )

    if cycle is not None:
        queryset = queryset.filter(cycle=cycle)

    return queryset.order_by("-cycle__period", "-id")


@transaction.atomic
def pay_commission_entry(
    commission: CommissionEntry,
    actor: User,
) -> tuple[CommissionEntry, LedgerEntry]:
    """
    Credit an APPROVED CommissionEntry into the member's Wallet using
    `Wallet.services.credit_wallet` and transition the entry to PAID.
    Idempotent: if already PAID, returns the existing entry and ledger record.
    """
    if not isinstance(commission, CommissionEntry) or commission.pk is None:
        raise ValidationError("A valid commission entry is required.")

    commission = (
        CommissionEntry.objects
        .select_for_update()
        .select_related("member", "cycle")
        .get(pk=commission.pk)
    )

    if commission.status == CommissionEntry.Status.PAID:
        ledger_entry = LedgerEntry.objects.filter(
            source_type=LedgerEntry.SourceType.COMMISSION,
            source_id=commission.pk,
            entry_type=LedgerEntry.EntryType.CREDIT,
        ).first()
        return commission, ledger_entry

    if commission.status != CommissionEntry.Status.APPROVED:
        raise ValidationError(
            "Only APPROVED commission entries can be paid to the wallet."
        )

    wallet = get_member_wallet(
        member=commission.member,
        create_if_missing=True,
    )

    ledger_entry = credit_wallet(
        wallet=wallet,
        amount=commission.amount,
        source_type=LedgerEntry.SourceType.COMMISSION,
        source_id=commission.pk,
        description=(
            f"{commission.commission_type} commission "
            f"for cycle {commission.cycle.period} (Entry #{commission.pk})"
        ),
        actor=actor,
    )

    commission.status = CommissionEntry.Status.PAID
    commission.save(update_fields=["status"])

    logger.info(
        "commission.paid entry_id=%s member_id=%s cycle_id=%s "
        "type=%s amount=%s ledger_entry_id=%s actor_id=%s",
        commission.pk,
        commission.member_id,
        commission.cycle_id,
        commission.commission_type,
        commission.amount,
        getattr(ledger_entry, "pk", None),
        getattr(actor, "pk", None),
    )

    return commission, ledger_entry


#region VolumeEngine
def _validate_cycle(cycle: MonthlyCommissionCycle) -> MonthlyCommissionCycle:
    if not isinstance(cycle, MonthlyCommissionCycle) or cycle.pk is None:
        raise ValidationError("A valid MonthlyCommissionCycle is required.")

    try:
        return MonthlyCommissionCycle.objects.get(pk=cycle.pk)
    except MonthlyCommissionCycle.DoesNotExist:
        raise ValidationError("Commission cycle does not exist.")


def _get_effective_max_depth(max_depth: int | None = None) -> int:
    if max_depth is not None:
        return _validate_non_negative_int(max_depth, "max_depth")

    active_config = (
        MLMSystemConfig.objects
        .filter(is_active=True)
        .only("max_tree_depth")
        .first()
    )
    if active_config is not None and active_config.max_tree_depth is not None:
        return active_config.max_tree_depth

    return MAX_TREE_DEPTH


def _calculate_loaded_order_volume(order: Order) -> Decimal:
    total_bv = Decimal("0.00")

    for item in order.items.all():
        quantity = item.quantity
        if isinstance(quantity, bool) or not isinstance(quantity, int) or quantity <= 0:
            raise ValidationError(
                f"Order #{order.pk} item #{item.pk} has an invalid quantity."
            )

        unit_bv = item.unit_bv
        if not isinstance(unit_bv, Decimal) or not unit_bv.is_finite() or unit_bv < Decimal("0"):
            raise ValidationError(
                f"Order #{order.pk} item #{item.pk} has an invalid unit_bv."
            )

        snapshot = item.product_snapshot
        if isinstance(snapshot, dict) and "bv" in snapshot:
            try:
                snapshot_bv = Decimal(str(snapshot["bv"]))
            except (InvalidOperation, ValueError, TypeError):
                raise ValidationError(
                    f"Order #{order.pk} item #{item.pk} has an invalid snapshot BV."
                )

            if not snapshot_bv.is_finite() or snapshot_bv < Decimal("0"):
                raise ValidationError(
                    f"Order #{order.pk} item #{item.pk} has an invalid snapshot BV."
                )

            if snapshot_bv != unit_bv:
                raise ValidationError(
                    f"Order #{order.pk} item #{item.pk} snapshot BV does not match unit_bv."
                )

            unit_bv = snapshot_bv

        expected_item_bv = (unit_bv * quantity).quantize(Decimal("0.01"))
        if (
            not isinstance(item.total_bv, Decimal)
            or not item.total_bv.is_finite()
            or item.total_bv.quantize(Decimal("0.01")) != expected_item_bv
        ):
            raise ValidationError(
                f"Order #{order.pk} item #{item.pk} total_bv does not match quantity * unit_bv."
            )

        total_bv += expected_item_bv

    return total_bv.quantize(Decimal("0.01"))


def get_eligible_orders(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    statuses: list[str] | None = None,
) -> QuerySet[Order]:
    """
    Return orders belonging to `member` and `cycle` matching eligible statuses.

    Defaults to business-eligible statuses: SHIPPED and DELIVERED.
    """
    member = _validate_member_profile(member, label="member")
    cycle = _validate_cycle(cycle)

    if statuses is None:
        allowed_statuses = DEFAULT_ELIGIBLE_ORDER_STATUSES
    else:
        if (
            isinstance(statuses, (str, bytes))
            or not isinstance(statuses, (list, tuple, set))
            or not statuses
        ):
            raise ValidationError(
                "statuses must be a non-empty collection of valid order statuses."
            )

        invalid_statuses = [
            status_value
            for status_value in statuses
            if status_value not in Order.Status.values
        ]
        if invalid_statuses:
            raise ValidationError(
                f"Invalid order status(es): {', '.join(str(s) for s in invalid_statuses)}."
            )

        allowed_statuses = list(statuses)

    return (
        Order.objects
        .filter(
            member=member,
            commission_cycle=cycle,
            status__in=allowed_statuses,
        )
        .order_by("created_at", "pk")
    )


def calculate_order_volume(order: Order) -> Decimal:
    """
    Calculate and verify an order's BV strictly from persisted OrderItem snapshots.
    """
    if not isinstance(order, Order) or order.pk is None:
        raise ValidationError("A valid saved Order is required.")

    try:
        fresh_order = Order.objects.prefetch_related("items").get(pk=order.pk)
    except Order.DoesNotExist:
        raise ValidationError("Order does not exist.")

    return _calculate_loaded_order_volume(fresh_order)


def get_member_personal_volume(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
) -> Decimal:
    """
    Calculate a member's Personal Business Volume (PBV) for the given cycle.
    """
    eligible_orders = get_eligible_orders(
        member=member,
        cycle=cycle,
    ).prefetch_related("items")

    total_pbv = Decimal("0.00")
    for order in eligible_orders:
        total_pbv += _calculate_loaded_order_volume(order)

    return total_pbv.quantize(Decimal("0.01"))


def get_member_team_volume(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    max_depth: int | None = None,
    include_personal: bool = False,
) -> Decimal:
    """
    Calculate team BV for a member in a cycle across downline up to max_depth.

    When max_depth is None, uses the active MLMSystemConfig.max_tree_depth
    (falling back to MAX_TREE_DEPTH).
    """
    member = _validate_member_profile(member, label="member")
    cycle = _validate_cycle(cycle)
    _validate_bool(include_personal, "include_personal")
    effective_depth = _get_effective_max_depth(max_depth)

    downline = get_downline_members(
        member=member,
        max_depth=effective_depth,
        active_only=False,
    )
    member_ids = [entry["member"].pk for entry in downline]
    if include_personal:
        member_ids.append(member.pk)

    if not member_ids:
        return Decimal("0.00")

    orders = (
        Order.objects
        .filter(
            member_id__in=member_ids,
            commission_cycle=cycle,
            status__in=DEFAULT_ELIGIBLE_ORDER_STATUSES,
        )
        .prefetch_related("items")
    )

    total_bv = Decimal("0.00")
    for order in orders:
        total_bv += _calculate_loaded_order_volume(order)

    return total_bv.quantize(Decimal("0.01"))


def calculate_period_volume(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    include_team: bool = False,
) -> Decimal:
    """
    Calculate a member's volume for a commission cycle.

    Returns PBV when include_team=False, or PBV + team BV when include_team=True.
    """
    _validate_bool(include_team, "include_team")

    if include_team:
        return get_member_team_volume(
            member=member,
            cycle=cycle,
            max_depth=None,
            include_personal=True,
        )

    return get_member_personal_volume(
        member=member,
        cycle=cycle,
    )
#endregion


#region CommissionCalculationEngine
UNILEVEL_MAX_LEVEL = 3


def _resolve_unilevel_rates(config_snapshot: dict) -> dict[int, Decimal]:
    if not isinstance(config_snapshot, dict):
        raise ValidationError("config_snapshot must be a dictionary.")

    raw_rates = config_snapshot.get("unilevel_rates")
    if not isinstance(raw_rates, dict) or not raw_rates:
        raise ValidationError("config_snapshot must contain a non-empty 'unilevel_rates' dict.")

    resolved: dict[int, Decimal] = {}
    for level in (1, 2, 3):
        raw_val = raw_rates.get(str(level))
        if raw_val is None and level in raw_rates:
            raw_val = raw_rates[level]
        if raw_val is None:
            raise ValidationError(f"config_snapshot.unilevel_rates is missing level '{level}'.")
        try:
            rate = Decimal(str(raw_val))
        except (InvalidOperation, ValueError, TypeError):
            raise ValidationError(f"Invalid unilevel rate for level {level}.")
        if not rate.is_finite() or not Decimal("0") <= rate <= Decimal("1"):
            raise ValidationError(f"Unilevel rate for level {level} must be between 0 and 1.")
        resolved[level] = rate

    return resolved


def _extract_rank_snapshot_info(raw_entry) -> tuple[bool, dict]:
    """
    Normalize an entry from `rank_snapshots_by_member` (accepts either a
    `MemberMonthlySnapshot` instance or a dict) into `(qualified, rank_snapshot_dict)`.
    """
    if isinstance(raw_entry, MemberMonthlySnapshot):
        snap = copy.deepcopy(raw_entry.rank_snapshot) if isinstance(raw_entry.rank_snapshot, dict) else {}
        return bool(raw_entry.qualified), snap

    if isinstance(raw_entry, dict):
        qualified = bool(raw_entry.get("qualified", False))
        inner = raw_entry.get("rank_snapshot")
        if isinstance(inner, dict):
            return qualified, copy.deepcopy(inner)
        return qualified, copy.deepcopy(raw_entry)

    return False, {}


def _validate_order_for_cycle(
    order: Order,
    cycle: MonthlyCommissionCycle,
) -> Order:
    if not isinstance(order, Order) or order.pk is None:
        raise ValidationError("A valid saved Order is required.")

    try:
        fresh_order = (
            Order.objects
            .select_related("member", "member__user")
            .prefetch_related("items")
            .get(pk=order.pk)
        )
    except Order.DoesNotExist:
        raise ValidationError("Order does not exist.")

    if fresh_order.commission_cycle_id != cycle.pk:
        raise ValidationError(
            f"Order #{fresh_order.pk} does not belong to commission cycle {cycle.period}."
        )

    if fresh_order.status not in DEFAULT_ELIGIBLE_ORDER_STATUSES:
        raise ValidationError(
            f"Order #{fresh_order.pk} status '{fresh_order.status}' is not eligible for commission."
        )

    return fresh_order


def calculate_order_commissions(
    order: Order,
    cycle: MonthlyCommissionCycle,
    config_snapshot: dict,
    rank_snapshots_by_member: dict,
) -> list[dict]:
    """
    Calculate Unilevel commissions generated by a single eligible order across
    levels 1–3, preserving true upline levels even when an intermediate upline
    is inactive or unqualified.
    """
    from Member.services import get_upline_chain

    cycle = _validate_cycle(cycle)
    order = _validate_order_for_cycle(order, cycle)
    unilevel_rates = _resolve_unilevel_rates(config_snapshot)

    if not isinstance(rank_snapshots_by_member, dict):
        raise ValidationError("rank_snapshots_by_member must be a dictionary.")

    order_bv = _calculate_loaded_order_volume(order)
    if order_bv <= Decimal("0.00"):
        return []

    uplines = get_upline_chain(
        member=order.member,
        max_depth=UNILEVEL_MAX_LEVEL,
        include_inactive=False,
    )

    results: list[dict] = []
    for upline_entry in uplines:
        level = upline_entry["level"]
        upline = upline_entry["member"]
        rate = unilevel_rates.get(level)
        if rate is None or rate <= Decimal("0"):
            continue

        snap_entry = rank_snapshots_by_member.get(upline.pk)
        if snap_entry is None:
            continue

        qualified, rank_snap_dict = _extract_rank_snapshot_info(snap_entry)
        if not qualified:
            continue

        # Strip embedded config_snapshot from per-entry rank_snapshot copy if present.
        rank_snap_dict.pop("config_snapshot", None)

        amount = (order_bv * rate).quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP,
        )
        if amount <= Decimal("0.00"):
            continue

        results.append({
            "member_id": upline.pk,
            "cycle_id": cycle.pk,
            "period": cycle.period,
            "commission_type": CommissionEntry.CommissionType.UNILEVEL,
            "amount": amount,
            "calculation_base": order_bv,
            "rate": rate,
            "level": level,
            "source_member_id": order.member_id,
            "source_order_id": order.pk,
            "rank_snapshot": rank_snap_dict,
            "calculation_details": {
                "calculation_type": "UNILEVEL_ORDER_COMMISSION",
                "order_number": order.order_number,
                "order_bv": str(order_bv),
                "level": level,
                "rate": str(rate),
                "source_member_id": order.member_id,
            },
            "entry": None,
        })

    return results


def calculate_member_commissions(
    member: MemberProfile,
    cycle: MonthlyCommissionCycle,
    member_snapshot: MemberMonthlySnapshot,
    eligible_orders: list[Order] | QuerySet[Order],
    network_context: dict,
) -> list[dict]:
    """
    Coordinate Unilevel (from `eligible_orders`), Matching Bonus, and Rank Bonus
    calculations for a member in `cycle` without writing to the database.

    `network_context` keys:
      - `config_snapshot` (dict, required)
      - `rank_snapshots_by_member` (dict, optional; defaults to {member.pk: member_snapshot})
      - `unilevel_results` (list[dict] | None, optional; passed to MatchingBonusEngine)
    """
    from MLMConfig.services import (
        _resolve_matching_bonus_rate,
        calculate_matching_bonus,
        calculate_member_rank_bonus,
        check_matching_eligibility,
        get_direct_members_unilevel_total,
        get_rank_bonus_config,
    )

    member = _validate_member_profile(member, label="member")
    cycle = _validate_cycle(cycle)

    if not isinstance(member_snapshot, MemberMonthlySnapshot) or member_snapshot.pk is None:
        raise ValidationError("A valid saved MemberMonthlySnapshot is required.")

    if member_snapshot.member_id != member.pk or member_snapshot.cycle_id != cycle.pk:
        raise ValidationError(
            "member_snapshot does not belong to the specified member and cycle."
        )

    if not isinstance(eligible_orders, (list, tuple, QuerySet)):
        raise ValidationError("eligible_orders must be a list, tuple, or QuerySet of Orders.")

    if not isinstance(network_context, dict):
        raise ValidationError("network_context must be a dictionary.")

    config_snapshot = network_context.get("config_snapshot")
    if not isinstance(config_snapshot, dict) or not config_snapshot:
        raise ValidationError("network_context must include a non-empty 'config_snapshot'.")

    rank_snapshots_by_member = network_context.get("rank_snapshots_by_member")
    if rank_snapshots_by_member is None:
        rank_snapshots_by_member = {member.pk: member_snapshot}
    elif not isinstance(rank_snapshots_by_member, dict):
        raise ValidationError("network_context['rank_snapshots_by_member'] must be a dict.")

    results: list[dict] = []

    # 1. Unilevel commissions generated by eligible_orders.
    for order in eligible_orders:
        results.extend(
            calculate_order_commissions(
                order=order,
                cycle=cycle,
                config_snapshot=config_snapshot,
                rank_snapshots_by_member=rank_snapshots_by_member,
            )
        )

    # 2. Matching Bonus earned by `member`.
    _, member_rank_snap = _extract_rank_snapshot_info(member_snapshot)
    member_rank_snap.pop("config_snapshot", None)

    eligibility = check_matching_eligibility(
        member=member,
        cycle=cycle,
        rank_snapshot=member_rank_snap,
        personal_volume=member_snapshot.personal_bv,
    )
    if eligibility["eligible"]:
        unilevel_input = network_context.get("unilevel_results")
        direct_total = get_direct_members_unilevel_total(
            member=member,
            cycle=cycle,
            unilevel_results=unilevel_input,
        )
        matching_rate = _resolve_matching_bonus_rate(cycle)
        matching_amount = calculate_matching_bonus(
            direct_members_unilevel_total=direct_total,
            rate=matching_rate,
        )
        if matching_amount > Decimal("0.00"):
            results.append({
                "member_id": member.pk,
                "cycle_id": cycle.pk,
                "period": cycle.period,
                "commission_type": CommissionEntry.CommissionType.MATCHING_BONUS,
                "amount": matching_amount,
                "calculation_base": direct_total,
                "rate": matching_rate,
                "level": None,
                "source_member_id": None,
                "source_order_id": None,
                "rank_snapshot": copy.deepcopy(member_rank_snap),
                "calculation_details": {
                    "calculation_type": "MATCHING_BONUS",
                    "direct_members_unilevel_total": str(direct_total),
                    "rate": str(matching_rate),
                },
                "entry": None,
            })

    # 3. Fixed monthly Rank Bonus earned by `member`.
    if isinstance(config_snapshot.get("rank_tiers"), list):
        rank_bonus_config = get_rank_bonus_config(config_snapshot)
        rank_bonus_result = calculate_member_rank_bonus(
            member=member,
            cycle=cycle,
            member_snapshot=member_snapshot,
            rank_bonus_config=rank_bonus_config,
        )
        if rank_bonus_result is not None:
            results.append(rank_bonus_result)

    return results


def collect_calculation_results(
    results: list[dict],
    cycle: MonthlyCommissionCycle,
) -> dict:
    """
    Validate and aggregate CommissionResult dictionaries produced by engines
    for reporting and persistence.
    """
    cycle = _validate_cycle(cycle)

    if not isinstance(results, (list, tuple)):
        raise ValidationError("results must be a list or tuple.")

    by_type = {
        ctype: Decimal("0.00")
        for ctype, _ in CommissionEntry.CommissionType.choices
    }
    counts_by_type = {
        ctype: 0
        for ctype, _ in CommissionEntry.CommissionType.choices
    }
    by_member: dict[int, Decimal] = {}
    total_amount = Decimal("0.00")

    for idx, item in enumerate(results):
        if not isinstance(item, dict):
            raise ValidationError(f"Result at index {idx} must be a dictionary.")

        if item.get("cycle_id") != cycle.pk:
            raise ValidationError(
                f"Result at index {idx} does not belong to cycle {cycle.period}."
            )

        ctype = item.get("commission_type")
        if ctype not in CommissionEntry.CommissionType.values:
            raise ValidationError(f"Invalid commission_type '{ctype}' at index {idx}.")

        member_id = item.get("member_id")
        if member_id is None:
            raise ValidationError(f"Result at index {idx} is missing member_id.")

        raw_amount = item.get("amount")
        if not isinstance(raw_amount, Decimal) or not raw_amount.is_finite() or raw_amount < Decimal("0"):
            raise ValidationError(f"Result at index {idx} has an invalid amount.")

        amount = raw_amount.quantize(Decimal("0.01"))
        by_type[ctype] = (by_type[ctype] + amount).quantize(Decimal("0.01"))
        counts_by_type[ctype] += 1
        by_member[member_id] = (by_member.get(member_id, Decimal("0.00")) + amount).quantize(Decimal("0.01"))
        total_amount = (total_amount + amount).quantize(Decimal("0.01"))

    return {
        "cycle_id": cycle.pk,
        "period": cycle.period,
        "total_results": len(results),
        "total_amount": total_amount,
        "by_type": by_type,
        "counts_by_type": counts_by_type,
        "by_member": by_member,
        "results": list(results),
    }


def _persist_unilevel_result(
    result: dict,
    cycle: MonthlyCommissionCycle,
    members_by_id: dict[int, MemberProfile],
    orders_by_id: dict[int, Order],
    actor=None,
) -> CommissionEntry:
    receiver = members_by_id.get(result["member_id"]) or MemberProfile.objects.select_related("user").get(pk=result["member_id"])
    source_member = members_by_id.get(result["source_member_id"]) or MemberProfile.objects.select_related("user").get(pk=result["source_member_id"])
    source_order = orders_by_id.get(result["source_order_id"]) or Order.objects.get(pk=result["source_order_id"])

    details = copy.deepcopy(result.get("calculation_details") or {})
    if actor is not None and getattr(actor, "pk", None) is not None:
        details.setdefault("actor_id", str(actor.pk))

    return create_commission_entry(
        member=receiver,
        cycle=cycle,
        commission_type=CommissionEntry.CommissionType.UNILEVEL,
        amount=result["amount"],
        calculation_base=result["calculation_base"],
        rate=result["rate"],
        level=result["level"],
        source_member=source_member,
        source_order=source_order,
        rank_snapshot=copy.deepcopy(result.get("rank_snapshot") or {}),
        calculation_details=details,
    )


def calculate_cycle_commissions(
    cycle: MonthlyCommissionCycle,
    members: list[MemberProfile] | None = None,
    dry_run: bool = False,
    actor=None,
) -> dict:
    """
    Run full commission orchestration for `cycle`:
      1. Unilevel order commissions (depths 1–3, true levels preserved)
      2. Matching Bonus on direct members' Unilevel totals
      3. Fixed monthly Rank Bonus from frozen cycle snapshot tiers

    When `dry_run=True`, performs all calculations without persisting entries.
    When `dry_run=False`, requires `cycle.status == PROCESSING` and persists all
    entries idempotently inside a single atomic transaction.
    """
    from MLMConfig.services import (
        _resolve_matching_bonus_rate,
        calculate_matching_bonus,
        calculate_member_rank_bonus,
        check_matching_eligibility,
        generate_matching_bonus_entry,
        generate_rank_bonus_entry,
        get_direct_members_unilevel_total,
        get_rank_bonus_config,
    )

    cycle = _validate_cycle(cycle)
    _validate_bool(dry_run, "dry_run")

    if not dry_run and cycle.status != MonthlyCommissionCycle.Status.PROCESSING:
        raise ValidationError(
            "Cycle commissions can only be persisted while the cycle is PROCESSING."
        )

    config_snapshot = cycle.config_snapshot
    if not isinstance(config_snapshot, dict) or not config_snapshot:
        raise ValidationError(
            "Cycle config_snapshot must be populated before calculating commissions."
        )

    _resolve_unilevel_rates(config_snapshot)
    rank_bonus_config = (
        get_rank_bonus_config(config_snapshot)
        if isinstance(config_snapshot.get("rank_tiers"), list)
        else []
    )
    matching_rate = _resolve_matching_bonus_rate(cycle)

    all_snapshots = list(
        MemberMonthlySnapshot.objects
        .filter(cycle=cycle)
        .select_related("member", "member__user", "cycle", "sponsor_snapshot")
        .order_by("member_id")
    )
    rank_snapshots_by_member = {snap.member_id: snap for snap in all_snapshots}
    members_by_id = {snap.member_id: snap.member for snap in all_snapshots}

    if members is not None:
        if not isinstance(members, (list, tuple, QuerySet)):
            raise ValidationError("members must be a list, tuple, or QuerySet of MemberProfile.")
        target_ids = {
            _validate_member_profile(m, label="member").pk
            for m in members
        }
        target_snapshots = [s for s in all_snapshots if s.member_id in target_ids]
    else:
        target_snapshots = all_snapshots
        target_ids = None

    orders_qs = (
        Order.objects
        .filter(
            commission_cycle=cycle,
            status__in=DEFAULT_ELIGIBLE_ORDER_STATUSES,
        )
        .select_related("member", "member__user")
        .prefetch_related("items")
        .order_by("created_at", "pk")
    )
    if target_ids is not None:
        orders_qs = orders_qs.filter(member_id__in=target_ids)

    eligible_orders = list(orders_qs)
    orders_by_id = {o.pk: o for o in eligible_orders}

    def _run_phases(locked_cycle: MonthlyCommissionCycle, persist: bool) -> list[dict]:
        all_results: list[dict] = []

        # Phase 1: Unilevel commissions for all eligible orders.
        unilevel_results: list[dict] = []
        for order in eligible_orders:
            order_results = calculate_order_commissions(
                order=order,
                cycle=locked_cycle,
                config_snapshot=config_snapshot,
                rank_snapshots_by_member=rank_snapshots_by_member,
            )
            for res in order_results:
                if persist:
                    res["entry"] = _persist_unilevel_result(
                        result=res,
                        cycle=locked_cycle,
                        members_by_id=members_by_id,
                        orders_by_id=orders_by_id,
                        actor=actor,
                    )
                unilevel_results.append(res)

        all_results.extend(unilevel_results)

        # Phase 2: Matching Bonus (uses DB when persisting a subset, or Phase 1 list).
        matching_source = None if (persist and target_ids is not None) else unilevel_results

        for snapshot in target_snapshots:
            member = snapshot.member
            _, member_rank_snap = _extract_rank_snapshot_info(snapshot)
            member_rank_snap.pop("config_snapshot", None)

            eligibility = check_matching_eligibility(
                member=member,
                cycle=locked_cycle,
                rank_snapshot=member_rank_snap,
                personal_volume=snapshot.personal_bv,
            )
            if not eligibility["eligible"]:
                continue

            direct_total = get_direct_members_unilevel_total(
                member=member,
                cycle=locked_cycle,
                unilevel_results=matching_source,
            )
            matching_amount = calculate_matching_bonus(
                direct_members_unilevel_total=direct_total,
                rate=matching_rate,
            )
            if matching_amount <= Decimal("0.00"):
                continue

            details = {
                "calculation_type": "MATCHING_BONUS",
                "direct_members_unilevel_total": str(direct_total),
                "rate": str(matching_rate),
            }
            entry = None
            if persist:
                entry = generate_matching_bonus_entry(
                    member=member,
                    cycle=locked_cycle,
                    amount=matching_amount,
                    calculation_details=details,
                    rank_snapshot=member_rank_snap,
                    actor=actor,
                    calculation_base=direct_total,
                    rate=matching_rate,
                )

            all_results.append({
                "member_id": member.pk,
                "cycle_id": locked_cycle.pk,
                "period": locked_cycle.period,
                "commission_type": CommissionEntry.CommissionType.MATCHING_BONUS,
                "amount": matching_amount,
                "calculation_base": direct_total,
                "rate": matching_rate,
                "level": None,
                "source_member_id": None,
                "source_order_id": None,
                "rank_snapshot": copy.deepcopy(member_rank_snap),
                "calculation_details": details,
                "entry": entry,
            })

        # Phase 3: Fixed monthly Rank Bonus.
        if rank_bonus_config:
            for snapshot in target_snapshots:
                rb_result = calculate_member_rank_bonus(
                    member=snapshot.member,
                    cycle=locked_cycle,
                    member_snapshot=snapshot,
                    rank_bonus_config=rank_bonus_config,
                )
                if rb_result is None:
                    continue

                if persist:
                    rb_result["entry"] = generate_rank_bonus_entry(
                        member=snapshot.member,
                        cycle=locked_cycle,
                        amount=rb_result["amount"],
                        calculation_details=rb_result["calculation_details"],
                        rank_snapshot=rb_result["rank_snapshot"],
                        actor=actor,
                    )

                all_results.append(rb_result)

        return all_results

    if dry_run:
        collected = collect_calculation_results(_run_phases(cycle, persist=False), cycle)
        collected["dry_run"] = True
        logger.info(
            "commission.cycle_calculated cycle_id=%s period=%s dry_run=True "
            "results=%s total_amount=%s counts=%s",
            cycle.pk,
            cycle.period,
            collected["total_results"],
            collected["total_amount"],
            collected["counts_by_type"],
        )
        return collected

    with transaction.atomic():
        locked_cycle = MonthlyCommissionCycle.objects.select_for_update().get(pk=cycle.pk)
        if locked_cycle.status != MonthlyCommissionCycle.Status.PROCESSING:
            raise ValidationError(
                "Cycle commissions can only be persisted while the cycle is PROCESSING."
            )
        collected = collect_calculation_results(
            _run_phases(locked_cycle, persist=True),
            locked_cycle,
        )
        collected["dry_run"] = False
        logger.info(
            "commission.cycle_calculated cycle_id=%s period=%s dry_run=False "
            "results=%s total_amount=%s counts=%s",
            locked_cycle.pk,
            locked_cycle.period,
            collected["total_results"],
            collected["total_amount"],
            collected["counts_by_type"],
        )
        return collected
#endregion


#region MonthlyCycleService
PERIOD_REGEX = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
VALID_RETRY_STEPS = {"snapshots", "calculate", "finalize"}


def _validate_period_string(period: str) -> str:
    if not isinstance(period, str):
        raise ValidationError("period must be a string in YYYY-MM format.")
    cleaned = period.strip()
    if not PERIOD_REGEX.match(cleaned):
        raise ValidationError("period must be in YYYY-MM format.")
    return cleaned


def _validate_active_actor(actor, label: str = "actor") -> User:
    if actor is None or getattr(actor, "pk", None) is None:
        raise ValidationError(f"A valid {label} is required.")
    if not getattr(actor, "is_active", False):
        raise ValidationError(f"{label} must be an active user.")
    return actor


def _period_datetime_bounds(period: str) -> tuple[datetime, datetime]:
    year_str, month_str = period.split("-")
    year, month = int(year_str), int(month_str)
    last_day = calendar.monthrange(year, month)[1]
    tz = timezone.get_current_timezone()
    start_dt = timezone.make_aware(datetime.combine(date(year, month, 1), time.min), tz)
    end_dt = timezone.make_aware(datetime.combine(date(year, month, last_day), time.max), tz)
    return start_dt, end_dt


def _find_unassigned_eligible_orders_for_period(period: str) -> QuerySet[Order]:
    start_dt, end_dt = _period_datetime_bounds(period)
    return (
        Order.objects
        .filter(
            commission_cycle__isnull=True,
            status__in=DEFAULT_ELIGIBLE_ORDER_STATUSES,
        )
        .filter(
            Q(delivered_at__range=(start_dt, end_dt))
            | Q(delivered_at__isnull=True, shipped_at__range=(start_dt, end_dt))
            | Q(
                delivered_at__isnull=True,
                shipped_at__isnull=True,
                created_at__range=(start_dt, end_dt),
            )
        )
        .order_by("created_at", "pk")
    )


@transaction.atomic
def create_monthly_cycle(
    period: str,
    created_by,
    config_snapshot: dict | None = None,
) -> MonthlyCommissionCycle:
    """
    Create a new `PENDING` MonthlyCommissionCycle for `period` (`YYYY-MM`).

    Note: `MonthlyCommissionCycle` stores `period` (YYYY-MM) instead of
    separate `start_date`/`end_date` columns.
    """
    period = _validate_period_string(period)
    created_by = _validate_active_actor(created_by, label="created_by")

    if config_snapshot is None:
        frozen_config = {}
    else:
        if not isinstance(config_snapshot, dict):
            raise ValidationError("config_snapshot must be a dictionary.")
        frozen_config = copy.deepcopy(config_snapshot)

    if MonthlyCommissionCycle.objects.filter(period=period).exists():
        raise ValidationError(f"A commission cycle for period '{period}' already exists.")

    try:
        cycle = MonthlyCommissionCycle.objects.create(
            period=period,
            status=MonthlyCommissionCycle.Status.PENDING,
            config_snapshot=frozen_config,
            created_by=created_by,
        )
    except IntegrityError:
        raise ValidationError(f"A commission cycle for period '{period}' already exists.")

    logger.info(
        "commission.cycle_created cycle_id=%s period=%s actor_id=%s",
        cycle.pk,
        cycle.period,
        getattr(created_by, "pk", None),
    )

    return cycle


def validate_cycle(
    cycle: MonthlyCommissionCycle,
    allow_retry: bool = False,
) -> bool:
    """
    Validate a cycle's state and configuration snapshot before execution.
    """
    cycle = _validate_cycle(cycle)
    _validate_bool(allow_retry, "allow_retry")

    if cycle.status == MonthlyCommissionCycle.Status.COMPLETED:
        raise ValidationError(
            "Completed commission cycles cannot be re-executed."
        )

    allowed_statuses = {
        MonthlyCommissionCycle.Status.PENDING,
        MonthlyCommissionCycle.Status.PROCESSING,
    }
    if allow_retry:
        allowed_statuses.add(MonthlyCommissionCycle.Status.FAILED)

    if cycle.status not in allowed_statuses:
        raise ValidationError(
            f"Cycle '{cycle.period}' in status '{cycle.status}' cannot be executed."
        )

    if cycle.status != MonthlyCommissionCycle.Status.PENDING and cycle.started_at is None:
        raise ValidationError(
            f"Cycle '{cycle.period}' has invalid state: started_at is missing."
        )

    if not isinstance(cycle.config_snapshot, dict):
        raise ValidationError("Cycle config_snapshot must be a dictionary.")

    return True


@transaction.atomic
def start_cycle(
    cycle: MonthlyCommissionCycle,
    actor,
) -> MonthlyCommissionCycle:
    """
    Transition a `PENDING` cycle to `PROCESSING`, set `started_at`, and freeze
    `config_snapshot` if not already populated.
    """
    from MLMConfig.services import build_cycle_config_snapshot

    _validate_active_actor(actor, label="actor")
    cycle = _validate_cycle(cycle)

    locked_cycle = MonthlyCommissionCycle.objects.select_for_update().get(pk=cycle.pk)
    if locked_cycle.status != MonthlyCommissionCycle.Status.PENDING:
        raise ValidationError(
            f"Only PENDING cycles can be started (current status: {locked_cycle.status})."
        )

    update_fields = ["status", "started_at"]
    if not locked_cycle.config_snapshot:
        locked_cycle.config_snapshot = build_cycle_config_snapshot(active_only=True)
        update_fields.append("config_snapshot")

    locked_cycle.status = MonthlyCommissionCycle.Status.PROCESSING
    locked_cycle.started_at = timezone.now()
    locked_cycle.save(update_fields=update_fields)

    logger.info(
        "commission.cycle_started cycle_id=%s period=%s actor_id=%s",
        locked_cycle.pk,
        locked_cycle.period,
        getattr(actor, "pk", None),
    )

    return locked_cycle


def prepare_cycle_data(
    cycle: MonthlyCommissionCycle,
    capture_config: bool = True,
) -> dict:
    """
    Prepare and return a `CycleContext` dictionary for engines.

    When `capture_config=True` and the cycle has no frozen config yet,
    captures the active `MLMSystemConfig` and `RankTierConfig` tiers atomically.
    """
    from MLMConfig.services import build_cycle_config_snapshot

    cycle = _validate_cycle(cycle)
    _validate_bool(capture_config, "capture_config")

    if capture_config and cycle.status == MonthlyCommissionCycle.Status.COMPLETED:
        raise ValidationError(
            "Cannot capture config_snapshot for a COMPLETED cycle."
        )

    if capture_config and not cycle.config_snapshot:
        with transaction.atomic():
            locked_cycle = MonthlyCommissionCycle.objects.select_for_update().get(pk=cycle.pk)
            if not locked_cycle.config_snapshot:
                locked_cycle.config_snapshot = build_cycle_config_snapshot(active_only=True)
                locked_cycle.save(update_fields=["config_snapshot"])
            cycle = locked_cycle

    assigned_orders = list(
        Order.objects
        .filter(
            commission_cycle=cycle,
            status__in=DEFAULT_ELIGIBLE_ORDER_STATUSES,
        )
        .select_related("member", "member__user")
        .prefetch_related("items")
        .order_by("created_at", "pk")
    )
    unassigned_orders = list(_find_unassigned_eligible_orders_for_period(cycle.period))

    existing_snapshots = list(
        MemberMonthlySnapshot.objects
        .filter(cycle=cycle)
        .select_related("member", "member__user", "cycle", "sponsor_snapshot")
    )
    existing_snapshots_by_member = {
        snap.member_id: snap for snap in existing_snapshots
    }

    order_member_ids = {
        order.member_id for order in assigned_orders
    } | {
        order.member_id for order in unassigned_orders
    }
    snapshot_member_ids = set(existing_snapshots_by_member.keys())

    members = list(
        MemberProfile.objects
        .filter(
            Q(
                approval_status=MemberProfile.ApprovalStatus.APPROVED,
                membership_status=MemberProfile.MembershipStatus.ACTIVE,
                user__is_active=True,
            )
            | Q(pk__in=order_member_ids | snapshot_member_ids)
        )
        .select_related("user", "sponsor", "current_rank")
        .order_by("tree_depth", "pk")
    )

    return {
        "cycle_id": cycle.pk,
        "period": cycle.period,
        "config_snapshot": copy.deepcopy(cycle.config_snapshot),
        "members": members,
        "existing_snapshots_by_member": existing_snapshots_by_member,
        "assigned_orders": assigned_orders,
        "unassigned_eligible_orders": unassigned_orders,
    }


@transaction.atomic
def generate_member_snapshots(
    cycle: MonthlyCommissionCycle,
    members: list[MemberProfile] | None = None,
    cycle_context: dict | None = None,
) -> list[MemberMonthlySnapshot]:
    """
    Assign unassigned eligible orders for `cycle.period` and idempotently create
    `MemberMonthlySnapshot` rows for each target member.

    Existing snapshots are preserved unchanged (never overwritten).
    """
    from MLMConfig.services import (
        GROUP_BV_MAX_DEPTH,
        build_cycle_config_snapshot,
        calculate_member_rank,
        create_rank_snapshot,
    )

    cycle = _validate_cycle(cycle)
    locked_cycle = MonthlyCommissionCycle.objects.select_for_update().get(pk=cycle.pk)

    if locked_cycle.status != MonthlyCommissionCycle.Status.PROCESSING:
        raise ValidationError(
            f"Snapshots can only be generated while cycle is PROCESSING "
            f"(current status: {locked_cycle.status})."
        )

    if not locked_cycle.config_snapshot:
        locked_cycle.config_snapshot = build_cycle_config_snapshot(active_only=True)
        locked_cycle.save(update_fields=["config_snapshot"])

    if cycle_context is None:
        cycle_context = prepare_cycle_data(locked_cycle, capture_config=False)
    elif not isinstance(cycle_context, dict):
        raise ValidationError("cycle_context must be a dictionary.")

    # Lock and assign unassigned eligible orders belonging to this period.
    unassigned_ids = [
        o.pk for o in _find_unassigned_eligible_orders_for_period(locked_cycle.period)
    ]
    if unassigned_ids:
        (
            Order.objects
            .select_for_update()
            .filter(pk__in=unassigned_ids, commission_cycle__isnull=True)
            .update(commission_cycle=locked_cycle)
        )

    if members is not None:
        if not isinstance(members, (list, tuple, QuerySet)):
            raise ValidationError("members must be a list, tuple, or QuerySet of MemberProfile.")
        target_members = [_validate_member_profile(m, label="member") for m in members]
    else:
        target_members = list(cycle_context.get("members") or [])

    existing_map = {
        snap.member_id: snap
        for snap in MemberMonthlySnapshot.objects
        .filter(cycle=locked_cycle)
        .select_related("member", "member__user", "cycle", "sponsor_snapshot")
    }

    min_pbv_raw = locked_cycle.config_snapshot.get("min_monthly_pbv", "0.00")
    min_pbv = Decimal(str(min_pbv_raw))

    snapshots: list[MemberMonthlySnapshot] = []
    created_count = 0
    for member in target_members:
        if member.pk in existing_map:
            snapshots.append(existing_map[member.pk])
            continue

        personal_bv = get_member_personal_volume(member=member, cycle=locked_cycle)
        group_bv = get_member_team_volume(
            member=member,
            cycle=locked_cycle,
            max_depth=GROUP_BV_MAX_DEPTH,
            include_personal=False,
        )

        # Count active direct frontline members who met min_monthly_pbv in this cycle.
        from Member.services import get_direct_members
        qualified_frontline_count = 0
        for frontline in get_direct_members(member=member, active_only=True):
            frontline_pbv = get_member_personal_volume(member=frontline, cycle=locked_cycle)
            if frontline_pbv >= min_pbv:
                qualified_frontline_count += 1

        volume_summary = {
            "personal_bv": personal_bv,
            "group_bv": group_bv,
            "qualified_frontline_count": qualified_frontline_count,
        }
        rank_result = calculate_member_rank(
            member=member,
            cycle=locked_cycle,
            volume_summary=volume_summary,
            min_monthly_pbv=min_pbv,
        )
        snapshot = create_rank_snapshot(
            member=member,
            cycle=locked_cycle,
            rank_result=rank_result,
            volume_summary=volume_summary,
            config_snapshot=locked_cycle.config_snapshot,
        )
        existing_map[member.pk] = snapshot
        snapshots.append(snapshot)
        created_count += 1

    logger.info(
        "commission.snapshots_generated cycle_id=%s period=%s "
        "assigned_orders=%s total_snapshots=%s created_snapshots=%s",
        locked_cycle.pk,
        locked_cycle.period,
        len(unassigned_ids),
        len(snapshots),
        created_count,
    )

    return snapshots


def run_commission_calculation(
    cycle: MonthlyCommissionCycle,
    cycle_context: dict | None = None,
    dry_run: bool = False,
    actor=None,
) -> dict:
    """
    Execute cycle commission calculations via `CommissionCalculationEngine`.
    """
    cycle = _validate_cycle(cycle)
    _validate_bool(dry_run, "dry_run")

    if not dry_run:
        validate_cycle(cycle, allow_retry=False)
        if cycle.status != MonthlyCommissionCycle.Status.PROCESSING:
            raise ValidationError(
                f"Cycle must be PROCESSING to persist calculations "
                f"(current status: {cycle.status})."
            )

    if cycle_context is not None and not isinstance(cycle_context, dict):
        raise ValidationError("cycle_context must be a dictionary.")

    return calculate_cycle_commissions(
        cycle=cycle,
        members=None,
        dry_run=dry_run,
        actor=actor,
    )


@transaction.atomic
def finalize_cycle(
    cycle: MonthlyCommissionCycle,
    actor,
    post_commissions_to_wallet: bool = False,
) -> MonthlyCommissionCycle:
    """
    Transition a `PROCESSING` cycle to `COMPLETED`, set `completed_at`, and
    sync `MemberProfile.current_rank` from each member's cycle snapshot
    (unless a newer `COMPLETED` cycle already exists).

    `post_commissions_to_wallet` defaults to `False` so commissions are never
    credited twice or before explicit payout policy approval. When `True`,
    only `APPROVED` CommissionEntry rows for the cycle are paid idempotently
    via `pay_commission_entry()`.
    """
    from MLMConfig.models import RankTierConfig

    _validate_active_actor(actor, label="actor")
    _validate_bool(post_commissions_to_wallet, "post_commissions_to_wallet")
    cycle = _validate_cycle(cycle)

    locked_cycle = MonthlyCommissionCycle.objects.select_for_update().get(pk=cycle.pk)
    if locked_cycle.status != MonthlyCommissionCycle.Status.PROCESSING:
        raise ValidationError(
            f"Only PROCESSING cycles can be finalized (current status: {locked_cycle.status})."
        )

    paid_count = 0
    if post_commissions_to_wallet:
        approved_entries = list(
            CommissionEntry.objects
            .select_for_update()
            .filter(
                cycle=locked_cycle,
                status=CommissionEntry.Status.APPROVED,
            )
            .order_by("pk")
        )
        for entry in approved_entries:
            pay_commission_entry(commission=entry, actor=actor)
            paid_count += 1

    # Sync live MemberProfile.current_rank only if no newer cycle is already COMPLETED.
    has_newer_completed_cycle = MonthlyCommissionCycle.objects.filter(
        status=MonthlyCommissionCycle.Status.COMPLETED,
        period__gt=locked_cycle.period,
    ).exists()

    rank_changes = 0
    if not has_newer_completed_cycle:
        snapshots = list(
            MemberMonthlySnapshot.objects
            .filter(cycle=locked_cycle)
            .select_related("member")
        )
        all_ranks = list(RankTierConfig.objects.all())
        ranks_by_id = {rank.pk: rank for rank in all_ranks}
        ranks_by_tier = {rank.tier_order: rank for rank in all_ranks}

        for snapshot in snapshots:
            rank_snap = snapshot.rank_snapshot if isinstance(snapshot.rank_snapshot, dict) else {}
            new_rank = None
            raw_rank_id = rank_snap.get("id")
            raw_tier_order = rank_snap.get("tier_order")

            if raw_rank_id in ranks_by_id:
                new_rank = ranks_by_id[raw_rank_id]
            elif raw_tier_order in ranks_by_tier:
                new_rank = ranks_by_tier[raw_tier_order]

            new_rank_id = new_rank.pk if new_rank is not None else None
            member = snapshot.member
            if member.current_rank_id != new_rank_id:
                member.current_rank = new_rank
                member.save(update_fields=["current_rank", "updated_at"])
                rank_changes += 1
                from Notification.services import notify_rank_changed
                notify_rank_changed(
                    member=member,
                    cycle=locked_cycle,
                    new_rank_name=new_rank.name if new_rank is not None else None,
                )

    locked_cycle.status = MonthlyCommissionCycle.Status.COMPLETED
    locked_cycle.completed_at = timezone.now()
    locked_cycle.save(update_fields=["status", "completed_at"])

    # Send one summary notification per member with commission entries in this cycle.
    from django.db.models import Sum
    from Notification.services import notify_cycle_finalized

    cycle_totals = (
        CommissionEntry.objects
        .filter(cycle=locked_cycle)
        .values("member_id")
        .annotate(total=Sum("amount"))
    )
    member_map = {
        m.pk: m
        for m in MemberProfile.objects.filter(
            pk__in=[row["member_id"] for row in cycle_totals]
        )
    }
    notified_count = 0
    for row in cycle_totals:
        m = member_map.get(row["member_id"])
        if m is not None:
            notify_cycle_finalized(
                member=m,
                cycle=locked_cycle,
                total_commission=row["total"] or Decimal("0"),
                credited=post_commissions_to_wallet,
            )
            notified_count += 1

    logger.info(
        "commission.cycle_finalized cycle_id=%s period=%s paid_entries=%s "
        "rank_changes=%s members_notified=%s posted_to_wallet=%s actor_id=%s",
        locked_cycle.pk,
        locked_cycle.period,
        paid_count,
        rank_changes,
        notified_count,
        post_commissions_to_wallet,
        getattr(actor, "pk", None),
    )

    return locked_cycle


@transaction.atomic
def fail_cycle(
    cycle: MonthlyCommissionCycle,
    error_code: str,
    error_message: str,
    actor=None,
) -> MonthlyCommissionCycle:
    """
    Mark a non-`COMPLETED` cycle as `FAILED` and record error audit context.
    """
    if not isinstance(error_code, str) or not error_code.strip():
        raise ValidationError("error_code is required.")
    if not isinstance(error_message, str) or not error_message.strip():
        raise ValidationError("error_message is required.")

    cycle = _validate_cycle(cycle)
    locked_cycle = MonthlyCommissionCycle.objects.select_for_update().get(pk=cycle.pk)

    if locked_cycle.status == MonthlyCommissionCycle.Status.COMPLETED:
        raise ValidationError("A COMPLETED cycle cannot be marked as FAILED.")

    now = timezone.now()
    error_record = {
        "error_code": error_code.strip(),
        "error_message": error_message.strip(),
        "failed_at": now.isoformat(),
        "actor_id": str(actor.pk) if actor is not None and getattr(actor, "pk", None) is not None else None,
    }

    snapshot = copy.deepcopy(locked_cycle.config_snapshot) if isinstance(locked_cycle.config_snapshot, dict) else {}
    snapshot["last_error"] = error_record
    history = list(snapshot.get("error_history") or [])
    history.append(error_record)
    snapshot["error_history"] = history

    locked_cycle.status = MonthlyCommissionCycle.Status.FAILED
    if locked_cycle.started_at is None:
        locked_cycle.started_at = now
    locked_cycle.config_snapshot = snapshot
    locked_cycle.save(update_fields=["status", "started_at", "config_snapshot"])

    logger.error(
        "commission.cycle_failed cycle_id=%s period=%s error_code=%s "
        "error_message=%r actor_id=%s",
        locked_cycle.pk,
        locked_cycle.period,
        error_record["error_code"],
        _clean_reason(error_record["error_message"]),
        getattr(actor, "pk", None),
    )

    return locked_cycle


@transaction.atomic
def retry_cycle(
    cycle: MonthlyCommissionCycle,
    actor,
    retry_from_step: str | None = None,
) -> dict:
    """
    Retry a `FAILED` commission cycle idempotently from the requested step
    (`"snapshots"` | `"calculate"` | `"finalize"`).

    Never duplicates existing `MemberMonthlySnapshot`, `CommissionEntry`, or
    `LedgerEntry` records.
    """
    _validate_active_actor(actor, label="actor")
    cycle = _validate_cycle(cycle)

    step = (retry_from_step or "snapshots").strip().lower()
    if step not in VALID_RETRY_STEPS:
        raise ValidationError(
            f"Invalid retry_from_step '{retry_from_step}'. "
            f"Must be one of: {', '.join(sorted(VALID_RETRY_STEPS))}."
        )

    locked_cycle = MonthlyCommissionCycle.objects.select_for_update().get(pk=cycle.pk)
    validate_cycle(locked_cycle, allow_retry=True)

    if locked_cycle.status != MonthlyCommissionCycle.Status.FAILED:
        raise ValidationError(
            f"Only FAILED cycles can be retried (current status: {locked_cycle.status})."
        )

    now = timezone.now()
    snapshot = copy.deepcopy(locked_cycle.config_snapshot) if isinstance(locked_cycle.config_snapshot, dict) else {}
    retry_history = list(snapshot.get("retry_history") or [])
    retry_history.append({
        "retried_at": now.isoformat(),
        "retry_from_step": step,
        "actor_id": str(actor.pk),
    })
    snapshot["retry_history"] = retry_history

    locked_cycle.status = MonthlyCommissionCycle.Status.PROCESSING
    if locked_cycle.started_at is None:
        locked_cycle.started_at = now
    locked_cycle.config_snapshot = snapshot
    locked_cycle.save(update_fields=["status", "started_at", "config_snapshot"])

    calc_result = None
    generated_snapshots = []

    if step == "snapshots":
        context = prepare_cycle_data(locked_cycle, capture_config=True)
        generated_snapshots = generate_member_snapshots(
            cycle=locked_cycle,
            cycle_context=context,
        )
        calc_result = run_commission_calculation(
            cycle=locked_cycle,
            cycle_context=context,
            dry_run=False,
            actor=actor,
        )
    elif step == "calculate":
        calc_result = run_commission_calculation(
            cycle=locked_cycle,
            dry_run=False,
            actor=actor,
        )
    elif step == "finalize":
        locked_cycle = finalize_cycle(
            cycle=locked_cycle,
            actor=actor,
            post_commissions_to_wallet=False,
        )

    logger.warning(
        "commission.cycle_retried cycle_id=%s period=%s step=%s "
        "snapshots_count=%s actor_id=%s",
        locked_cycle.pk,
        locked_cycle.period,
        step,
        len(generated_snapshots),
        getattr(actor, "pk", None),
    )

    return {
        "cycle": locked_cycle,
        "retry_from_step": step,
        "snapshots_count": len(generated_snapshots),
        "calculation_result": calc_result,
    }
#endregion
