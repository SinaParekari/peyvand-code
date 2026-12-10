
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models
from django.db.models import Q


class MLMSystemConfig(models.Model):

    #minimum personal buy value for qualify for commission
    min_monthly_pbv = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("2000000"),
        validators=[MinValueValidator(Decimal("0"))],
    )

    #minimum payout request
    min_payout_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("500000"),
        validators=[MinValueValidator(Decimal("0"))],
    )

    #inactive user after this amount of months
    inactivity_threshold_months = models.PositiveSmallIntegerField(
        default=3,
        validators=[MinValueValidator(1)],
    )

    #we have bonus for qualified members
    matching_bonus_rate = models.DecimalField(
        max_digits=5,
        decimal_places=4,
        default=Decimal("0.10"),
        validators=[
            MinValueValidator(Decimal("0")),
            MaxValueValidator(Decimal("1")),
        ],
    )

    # we will have three level depth for a member that will get commission from them
    unilevel_rates = models.JSONField(
        default=dict,
    )

    max_tree_depth = models.PositiveSmallIntegerField(
        default=10,
        validators=[MinValueValidator(1)],
    )

    #we will have just one active config
    is_active = models.BooleanField(
        default=True,
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    updated_at = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        verbose_name = "MLM System Configuration"
        verbose_name_plural = "MLM System Configurations"
        ordering = ["-created_at"]

        constraints = [
            models.UniqueConstraint(
                fields=["is_active"],
                condition=Q(is_active=True),
                name="unique_active_mlm_config",
            ),
        ]

    def clean(self):
        super().clean()

        rates = self.unilevel_rates

        if not isinstance(rates, dict):
            raise ValidationError({
                "unilevel_rates": "Rates must be a JSON object."
            })

        expected_levels = {"1", "2", "3"}

        if set(rates.keys()) != expected_levels:
            raise ValidationError({
                "unilevel_rates": "Rates must contain levels 1, 2 and 3."
            })

        for level, rate in rates.items():
            try:
                rate = Decimal(str(rate))
            except Exception:
                raise ValidationError({
                    "unilevel_rates": f"Invalid rate for level {level}."
                })

            if not rate.is_finite() or not Decimal("0") <= rate <= Decimal("1"):
                raise ValidationError({
                    "unilevel_rates": f"Rate for level {level} must be between 0 and 1."
                })

    def __str__(self):
        return f"MLM Configuration #{self.pk}"


class RankTierConfig(models.Model):

    tier_order = models.PositiveSmallIntegerField(
        unique=True,
        validators=[MinValueValidator(1)],
    )

    name = models.CharField(
        max_length=20,
        unique=True,
    )

    required_pbv = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )

    #GROUP PV : sum of subset members pv
    required_group_bv = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )

    # minimum active subset members
    required_qualified_frontline = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(0)],
    )

    rank_bonus_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )

    matching_bonus_eligible = models.BooleanField(
        default=False,
    )

    is_active = models.BooleanField(
        default=True,
    )

    class Meta:
        verbose_name = "Rank Tier Configuration"
        verbose_name_plural = "Rank Tier Configurations"
        ordering = ["tier_order"]

        constraints = [
            models.CheckConstraint(
                condition=Q(tier_order__gte=1),
                name="rank_tier_order_gte_1",
            ),
            models.CheckConstraint(
                condition=Q(required_pbv__gte=0),
                name="rank_required_pbv_gte_0",
            ),
            models.CheckConstraint(
                condition=Q(required_group_bv__gte=0),
                name="rank_required_group_bv_gte_0",
            ),
            models.CheckConstraint(
                condition=Q(rank_bonus_amount__gte=0),
                name="rank_bonus_amount_gte_0",
            ),
        ]

    def __str__(self):
        return f"{self.name} (Tier {self.tier_order})"

