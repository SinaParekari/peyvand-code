from django.conf import settings
from django.conf import settings
from django.core.validators import RegexValidator
from django.db import models
from django.db.models import Q
from decimal import Decimal
from django.core.validators import MinValueValidator


class MonthlyCommissionCycle(models.Model):

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PROCESSING = "PROCESSING", "Processing"
        COMPLETED = "COMPLETED", "Completed"
        FAILED = "FAILED", "Failed"

    period = models.CharField(
        max_length=7,
        unique=True,
        validators=[
            RegexValidator(
                regex=r"^\d{4}-(0[1-9]|1[0-2])$",
                message="Period must be in YYYY-MM format.",
            )
        ],
    )

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )

    config_snapshot = models.JSONField(default=dict)

    started_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    completed_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_commission_cycles",
    )

    class Meta:
        ordering = ["-period"]

        constraints = [
            models.CheckConstraint(
                condition=(
                    ~Q(status="COMPLETED")
                    | Q(completed_at__isnull=False)
                ),
                name="completed_cycle_requires_completed_at",
            ),

            models.CheckConstraint(
                condition=(
                    Q(status="PENDING")
                    | Q(started_at__isnull=False)
                ),
                name="started_cycle_requires_started_at",
            ),
        ]

    def __str__(self):
        return f"{self.period} - {self.status}"

#TODO :
"""
### MonthlyCommissionCycle – Model & Service Layer Rules

**Model Layer**

1. The `period` field must follow the `YYYY-MM` format.
2. Enforce unique periods at the database level.
3. Use TextChoices for cycle statuses.
4. Store the complete calculation configuration in `config_snapshot`.
5. Use `default=dict` for JSONField; never use a mutable dictionary as a direct default.
6. A COMPLETED cycle must have `completed_at`.
7. Any cycle that has started must have `started_at`.
8. Do not store calculated commission results inside the cycle configuration snapshot.

**Service Layer**

1. Only one commission cycle may exist for each period.
2. Only valid status transitions are allowed.
3. Snapshot all relevant configuration before starting calculations.
4. Never use current configuration values to recalculate an existing historical cycle.
5. Prevent concurrent execution of the same cycle using database locking.
6. Use transaction.atomic() for financial calculations and commission record creation.
7. Prevent duplicate commission records when retrying failed calculations.
8. Do not allow normal re-execution of COMPLETED cycles.
9. Use explicit adjustment or reversal operations for correcting finalized commissions.
10. Handle failed calculations without leaving partially committed financial results.
11. Keep cycle status transitions and timestamp updates inside dedicated service functions.
12. Use Decimal for all financial calculations.

**Historical Integrity**

- A completed commission cycle must remain reproducible from its stored configuration and historical input data.
- Changes to global MLM settings or rank configurations must never silently alter completed cycles.
- Preserve audit information for retries and corrections.
"""

class MemberMonthlySnapshot(models.Model):

    member = models.ForeignKey(
        "Member.MemberProfile",
        on_delete=models.PROTECT,
        related_name="monthly_snapshots",
    )

    cycle = models.ForeignKey(
        "MonthlyCommissionCycle",
        on_delete=models.PROTECT,
        related_name="member_snapshots",
    )

    sponsor_snapshot = models.ForeignKey(
        "Member.MemberProfile",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="sponsored_monthly_snapshots",
    )

    personal_bv = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        default=Decimal("0"),
        validators=[MinValueValidator(Decimal("0"))],
    )

    group_bv = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        default=Decimal("0"),
        validators=[MinValueValidator(Decimal("0"))],
    )

    qualified_frontline_count = models.PositiveSmallIntegerField(
        default=0,
    )

    rank_snapshot = models.JSONField(default=dict)

    qualified = models.BooleanField(default=False)

    unqualified_reason = models.TextField(
        blank=True,
        default="",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-cycle__period", "member_id"]

        constraints = [
            models.UniqueConstraint(
                fields=["member", "cycle"],
                name="unique_member_monthly_snapshot",
            ),

            models.CheckConstraint(
                condition=Q(personal_bv__gte=0),
                name="member_snapshot_personal_bv_gte_zero",
            ),

            models.CheckConstraint(
                condition=Q(group_bv__gte=0),
                name="member_snapshot_group_bv_gte_zero",
            ),
        ]

        indexes = [
            models.Index(
                fields=["cycle", "qualified"],
                name="snapshot_cycle_qualified_idx",
            ),
        ]

    def __str__(self):
        return f"{self.member_id} - {self.cycle.period}"

#TODO :
"""
### MemberMonthlySnapshot – Model & Service Layer Rules

**Model Layer**

1. Enforce uniqueness of `(member, cycle)` using a UniqueConstraint.
2. Use PROTECT for member, cycle, and sponsor_snapshot relationships.
3. Store personal_bv and group_bv as DecimalField, never FloatField.
4. Prevent negative BV values using database CheckConstraints.
5. Store historical rank information in rank_snapshot JSONField.
6. Never use a ForeignKey to RankTierConfig for historical rank snapshots.
7. Store member status information at the time of the monthly calculation.
8. Use default=dict for JSONField.
9. Keep historical snapshot records independent of current MemberProfile and RankTierConfig values.

**Service Layer**

1. Create exactly one snapshot for each member in each commission cycle.
2. Calculate personal_bv using eligible orders belonging to the member during the target cycle.
3. Calculate group_bv using eligible orders from descendants at depths 1, 2, and 3 only.
4. Do not include the member's own personal BV in group_bv.
5. Calculate qualified_frontline_count using direct referrals at depth 1 only.
6. Determine qualification using the configuration snapshot of the current commission cycle.
7. Determine rank using the rank requirements applicable to that cycle.
8. Store the complete rank information in rank_snapshot.
9. Store sponsor and membership status as they existed when the cycle was calculated.
10. Store a meaningful reason when a member is not qualified.
11. Prevent duplicate snapshots during concurrent cycle execution.
12. Never modify finalized snapshots when current member, sponsor, product, or rank information changes.
13. Use database transactions to ensure snapshot creation is consistent with commission calculation.

**Historical Integrity**

- A completed cycle must preserve all member performance and qualification data.
- Historical reports must use MemberMonthlySnapshot rather than current MemberProfile values.
- Recalculations of completed cycles must use an explicit correction process.
"""

class CommissionEntry(models.Model):

    class CommissionType(models.TextChoices):
        UNILEVEL = "UNILEVEL", "Unilevel"
        MATCHING_BONUS = "MATCHING_BONUS", "Matching Bonus"
        RANK_BONUS = "RANK_BONUS", "Rank Bonus"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        APPROVED = "APPROVED", "Approved"
        PAID = "PAID", "Paid"
        CANCELLED = "CANCELLED", "Cancelled"

    member = models.ForeignKey(
        "Member.MemberProfile",
        on_delete=models.PROTECT,
        related_name="commission_entries",
    )

    cycle = models.ForeignKey(
        "MonthlyCommissionCycle",
        on_delete=models.PROTECT,
        related_name="commission_entries",
    )

    commission_type = models.CharField(
        max_length=20,
        choices=CommissionType.choices,
    )

    amount = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )

    calculation_base = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal("0"))],
    )

    rate = models.DecimalField(
        max_digits=7,
        decimal_places=6,
        null=True,
        blank=True,
        validators=[
            MinValueValidator(Decimal("0")),
        ],
    )

    level = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
    )

    source_member = models.ForeignKey(
        "Member.MemberProfile",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="generated_commissions",
    )

    source_order = models.ForeignKey(
        "Order.Order",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="commission_entries",
    )

    rank_snapshot = models.JSONField(default=dict)

    calculation_details = models.JSONField(default=dict)

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )

    idempotency_key = models.CharField(
        max_length=255,
        unique=True,
        editable=False,
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

        constraints = [
            # Amount must be positive
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name="commission_amount_gt_zero",
            ),

            # Rate must be between 0 and 1
            models.CheckConstraint(
                condition=(
                        Q(rate__isnull=True)
                        | Q(rate__gte=0, rate__lte=1)
                ),
                name="commission_rate_valid",
            ),

            # One Unilevel commission per receiver/order/level/cycle
            models.UniqueConstraint(
                fields=["member", "cycle", "source_order", "level"],
                condition=Q(commission_type="UNILEVEL"),
                name="unique_unilevel_commission",
            ),

            # One Matching Bonus per member/cycle
            models.UniqueConstraint(
                fields=["member", "cycle"],
                condition=Q(commission_type="MATCHING_BONUS"),
                name="unique_matching_bonus_per_cycle",
            ),

            # One Rank Bonus per member/cycle
            models.UniqueConstraint(
                fields=["member", "cycle"],
                condition=Q(commission_type="RANK_BONUS"),
                name="unique_rank_bonus_per_cycle",
            ),

            # UNILEVEL requires its source information
            models.CheckConstraint(
                condition=(
                        ~Q(commission_type="UNILEVEL")
                        | Q(
                    source_order__isnull=False,
                    source_member__isnull=False,
                    calculation_base__isnull=False,
                    rate__isnull=False,
                    level__in=[1, 2, 3],
                )
                ),
                name="unilevel_source_data_required",
            ),

            # MATCHING_BONUS requires its calculation base and rate
            models.CheckConstraint(
                condition=(
                        ~Q(commission_type="MATCHING_BONUS")
                        | Q(
                    calculation_base__isnull=False,
                    rate__isnull=False,
                    level__isnull=True,
                    source_order__isnull=True,
                    source_member__isnull=True,
                )
                ),
                name="matching_bonus_data_valid",
            ),

            # RANK_BONUS must not have Unilevel-specific source fields
            models.CheckConstraint(
                condition=(
                        ~Q(commission_type="RANK_BONUS")
                        | Q(
                    level__isnull=True,
                    source_order__isnull=True,
                    source_member__isnull=True,
                )
                ),
                name="rank_bonus_data_valid",
            ),
        ]

    def __str__(self):
        return (
            f"{self.member_id} - "
            f"{self.commission_type} - "
            f"{self.amount}"
        )

#TODO :
"""
### CommissionEntry – Model & Service Layer Rules

**Model Layer**

1. Use TextChoices for commission types and statuses.
2. Use PROTECT for member, cycle, source_member, and source_order relationships.
3. Store all monetary values using DecimalField.
4. Enforce positive commission amounts using database constraints.
5. Store historical rank information in rank_snapshot JSONField.
6. Use calculation_details only for additional calculation information and audit context.
7. Keep receiver (member) separate from activity source (source_member).
8. Enforce commission uniqueness using type-specific UniqueConstraints.
9. UNILEVEL entries must have source_order, source_member, calculation_base, rate, and level.
10. MATCHING_BONUS entries must have calculation_base and rate.
11. RANK_BONUS entries must preserve the applicable rank snapshot.
12. Use default=dict for JSONField.

**Service Layer**

1. Calculate all commission amounts on the backend using Decimal.
2. Never accept commission amounts or calculation rates directly from frontend input.
3. Use the configuration snapshot of the corresponding commission cycle.
4. Generate UNILEVEL commissions only for eligible source orders and valid uplines.
5. Generate MATCHING_BONUS from eligible direct members' UNILEVEL commission entries.
6. Generate RANK_BONUS based on the rank earned in the corresponding cycle.
7. Prevent duplicate commission generation during retries and concurrent execution.
8. Validate commission status transitions.
9. Do not allow direct modification of finalized commission records.
10. Use adjustment or reversal records to correct finalized financial results.
11. Preserve calculation inputs and source references for auditability.
12. Ensure commission creation and order-cycle assignment are transactionally consistent.

**Historical Integrity**

- Never recalculate completed historical commissions using current configuration.
- Never silently modify commission amounts after approval or payment.
- Preserve the original commission record when a correction is required.
- Keep a clear audit trail for every financial adjustment.
"""
