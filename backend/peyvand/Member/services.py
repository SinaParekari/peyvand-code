
import secrets
import string
from user.models import User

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

#TODO : got lots of thing to do

from datetime import date




@transaction.atomic
def change_sponsor(
    member: MemberProfile | None = None,
    new_sponsor: MemberProfile | None = None,
    actor: User | None = None,
    reason: str | None = None,
    effective_from: date | None = None,
) -> SponsorChangeLog:

    """
    Change the sponsor of a member and transfer its entire subtree.

    All tree paths and depths are updated atomically.
    """

    # 1. Validate actor
    if actor is None:
        raise ValidationError("Actor is required.")

    if not actor.is_active:
        raise ValidationError("Actor must be active.")

    # 2. Validate and lock member
    if member is None:
        raise ValidationError("Member is required.")

    try:
        member = MemberProfile.objects.select_for_update().get(
            pk=member.pk
        )
    except MemberProfile.DoesNotExist:
        raise ValidationError("Member does not exist.")

    # 3. Lock and validate new sponsor
    if new_sponsor is not None:

        try:
            new_sponsor = MemberProfile.objects.select_for_update().get(
                pk=new_sponsor.pk
            )
        except MemberProfile.DoesNotExist:
            raise ValidationError("New sponsor does not exist.")

        if new_sponsor.pk == member.pk:
            raise ValidationError(
                "A member cannot be their own sponsor."
            )

        if new_sponsor.approval_status != "APPROVED":
            raise ValidationError(
                "New sponsor must be approved."
            )

        if new_sponsor.membership_status != "ACTIVE":
            raise ValidationError(
                "New sponsor must be active."
            )

        # 4. Prevent circular relationship
        if new_sponsor.tree_path.startswith(member.tree_path):
            raise ValidationError(
                "Cannot assign a descendant as sponsor."
            )

    # 5. Store old values
    old_sponsor = member.sponsor
    old_path = member.tree_path
    old_depth = member.tree_depth

    # 6. Prevent unnecessary changes
    if old_sponsor == new_sponsor:
        raise ValidationError(
            "Member already has this sponsor."
        )

    # 7. Lock entire subtree
    descendants = list(
        MemberProfile.objects.select_for_update()
        .filter(tree_path__startswith=old_path)
        .order_by("tree_depth", "pk")
    )

    if not descendants or descendants[0].pk != member.pk:
        raise ValidationError(
            "Member tree structure is inconsistent."
        )

    # 8. Calculate new base path and depth
    if new_sponsor is None:
        new_base_path = f"/{member.pk}/"
        new_base_depth = 0

    else:
        new_base_path = f"{new_sponsor.tree_path}{member.pk}/"
        new_base_depth = new_sponsor.tree_depth + 1

    # 9. Validate maximum depth
    subtree_height = max(
        item.tree_depth - old_depth
        for item in descendants
    )

    if new_base_depth + subtree_height > MAX_TREE_DEPTH:
        raise ValidationError(
            f"Moving this subtree exceeds maximum depth "
            f"({MAX_TREE_DEPTH})."
        )

    # 10. Update paths and depths
    new_tree_path = new_base_path

    for item in descendants:

        relative_path = item.tree_path[len(old_path):]

        item.tree_path = new_base_path + relative_path

        item.tree_depth = (
            new_base_depth + (item.tree_depth - old_depth)
        )

        if item.pk == member.pk:
            item.sponsor = new_sponsor

        if len(item.tree_path) > item._meta.get_field(
            "tree_path"
        ).max_length:
            raise ValidationError(
                "New tree path exceeds maximum allowed length."
            )

        item.save(
            update_fields=[
                "sponsor",
                "tree_path",
                "tree_depth",
            ]
        )

    # 11. Create change log
    log = SponsorChangeLog.objects.create(
        member=member,
        old_sponsor=old_sponsor,
        new_sponsor=new_sponsor,
        old_tree_path=old_path,
        new_tree_path=new_tree_path,
        changed_by=actor,
        reason=reason,
        effective_from=effective_from,
    )

    return log




