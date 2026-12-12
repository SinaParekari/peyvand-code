
import secrets
import string

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import transaction

from .models import MemberProfile, SponsorChangeLog


User = get_user_model()

MAX_TREE_DEPTH = 10
REFERRAL_CODE_LENGTH = 10


def generate_referral_code():
    """Generate a unique referral code."""

    characters = string.ascii_uppercase + string.digits

    for _ in range(10):
        code = "".join(
            secrets.choice(characters)
            for _ in range(REFERRAL_CODE_LENGTH)
        )

        if not MemberProfile.objects.filter(
            referral_code=code
        ).exists():
            return code

    raise RuntimeError("Could not generate a unique referral code.")


@transaction.atomic
def create_member(
    user_data: dict,
    profile_data: dict,
    password: str,
    sponsor: MemberProfile | None = None,
    actor: User | None = None,
) -> MemberProfile:
    """
    Create a User and its MemberProfile.

    New members are created with PENDING approval status.
    """

    # 1. Validate password
    if not password:
        raise ValidationError("Password is required.")

    # 2. Validate user data
    user_data = user_data.copy()
    profile_data = profile_data.copy()

    if not user_data.get("phone_number"):
        raise ValidationError("Phone number is required.")

    # Role and privileged fields must not be controlled by input.
    protected_user_fields = {
        "id",
        "username",
        "password",
        "role",
        "is_staff",
        "is_superuser",
        "is_active",
    }

    if protected_user_fields.intersection(user_data):
        raise ValidationError(
            "User data contains protected fields."
        )

    # 3. Validate profile data
    protected_profile_fields = {
        "id",
        "user",
        "referral_code",
        "sponsor",
        "tree_path",
        "tree_depth",
        "approval_status",
        "approved_by",
        "approved_at",
        "created_at",
        "updated_at",
    }

    if protected_profile_fields.intersection(profile_data):
        raise ValidationError(
            "Profile data contains protected fields."
        )

    # 4. Validate sponsor and lock its row
    if sponsor is not None:

        try:
            sponsor = MemberProfile.objects.select_for_update().get(
                pk=sponsor.pk
            )
        except MemberProfile.DoesNotExist:
            raise ValidationError("Sponsor does not exist.")

        if sponsor.approval_status != MemberProfile.ApprovalStatus.APPROVED:
            raise ValidationError(
                "Sponsor must be an approved member."
            )

        if sponsor.membership_status != MemberProfile.MembershipStatus.ACTIVE:
            raise ValidationError(
                "Sponsor must have an active membership."
            )

        tree_depth = sponsor.tree_depth + 1

    else:
        tree_depth = 0

    # 5. Check maximum tree depth
    if tree_depth > MAX_TREE_DEPTH:
        raise ValidationError(
            f"Maximum referral depth is {MAX_TREE_DEPTH}."
        )

    # 6. Create User
    phone_number = user_data.pop("phone_number")

    user = User.objects.create_user(
        phone_number=phone_number,
        password=password,
        role=User.Role.MEMBER,
        is_active=True,
        is_staff=False,
        is_superuser=False,
        **user_data,
    )

    # 7. Generate referral code
    referral_code = generate_referral_code()

    # 8. Create MemberProfile
    member = MemberProfile.objects.create(
        user=user,
        sponsor=sponsor,
        referral_code=referral_code,
        tree_path="/",
        tree_depth=tree_depth,
        approval_status=MemberProfile.ApprovalStatus.PENDING,
        membership_status=MemberProfile.MembershipStatus.ACTIVE,
        **profile_data,
    )

    # 9. Calculate Materialized Path
    if sponsor is None:
        member.tree_path = f"/{member.pk}/"
    else:
        member.tree_path = f"{sponsor.tree_path}{member.pk}/"

    member.save(update_fields=["tree_path"])

    return member




