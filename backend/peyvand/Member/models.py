
import uuid

from django.conf import settings
from django.core.validators import RegexValidator
from django.db import models


class MemberProfile(models.Model):

    class ApprovalStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"

    class MembershipStatus(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        INACTIVE = "INACTIVE", "Inactive"
        SUSPENDED = "SUSPENDED", "Suspended"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="member_profile",
    )

    referral_code = models.CharField(
        max_length=20,
        unique=True,
        editable=False,
    )

    sponsor = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="direct_referrals",
    )

    tree_path = models.CharField(
        max_length=500,
        db_index=True,
        editable=False,
    )

    tree_depth = models.PositiveSmallIntegerField(
        default=0,
        db_index=True,
        editable=False,
    )

    approval_status = models.CharField(
        max_length=10,
        choices=ApprovalStatus.choices,
        default=ApprovalStatus.PENDING,
    )

    membership_status = models.CharField(
        max_length=10,
        choices=MembershipStatus.choices,
        default=MembershipStatus.ACTIVE,
    )

    current_rank = models.ForeignKey(
        "MLMConfig.RankTierConfig",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="members",
    )

    consecutive_unqualified_months = models.PositiveIntegerField(
        default=0,
    )

    iban = models.CharField(
        max_length=26,
        null=True,
        blank=True,
        validators=[
            RegexValidator(
                regex=r"^IR[0-9]{24}$",
                message="Enter a valid Iranian IBAN.",
            )
        ],
    )

    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_members",
    )

    approved_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Member Profile"
        verbose_name_plural = "Member Profiles"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Member: {self.user}"
