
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
        "MemberProfile",
        on_delete=models.PROTECT,
        related_name="monthly_snapshots",
    )

    cycle = models.ForeignKey(
        "MonthlyCommissionCycle",
        on_delete=models.PROTECT,
        related_name="member_snapshots",
    )

    sponsor_snapshot = models.ForeignKey(
        "MemberProfile",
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