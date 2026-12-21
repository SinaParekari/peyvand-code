from datetime import date
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction, IntegrityError
from django.db.models import QuerySet, Sum, Count

from Commission.models import MonthlyCommissionCycle, CommissionEntry
from Member.models import MemberProfile
from Order.models import Order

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
