from datetime import date
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError
from django.db import transaction, IntegrityError
from django.db.models import QuerySet, Sum, Count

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

    return CommissionEntry.objects.filter(
        pk__in=[commission.pk for commission in commissions]
    ).update(
        status=CommissionEntry.Status.APPROVED
    )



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
