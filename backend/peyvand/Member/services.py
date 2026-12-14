
import secrets
import string
from user.models import User
from datetime import date

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import transaction

from .models import MemberProfile, SponsorChangeLog
from Wallet.services import create_wallet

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

def validate_member_hierarchy(
    member: MemberProfile | None,
    proposed_sponsor: MemberProfile | None = None,
    max_depth: int = MAX_TREE_DEPTH,
) -> None:
    """
    Validate a proposed member position in the Unilevel hierarchy.

    member=None means a new member is being created.
    This function does not modify the database.
    """

    # 1. Validate max_depth.
    if max_depth < 0:
        raise ValidationError("Maximum depth cannot be negative.")

    # 2. Validate the existing member, if provided.
    if member is not None:
        if member.pk is None:
            raise ValidationError("Member must already exist in the database.")

        if not MemberProfile.objects.filter(pk=member.pk).exists():
            raise ValidationError("Member does not exist.")

    # 3. Validate the proposed sponsor, if provided.
    if proposed_sponsor is not None:
        if proposed_sponsor.pk is None:
            raise ValidationError("Sponsor must exist in the database.")

        try:
            proposed_sponsor = MemberProfile.objects.get(
                pk=proposed_sponsor.pk
            )
        except MemberProfile.DoesNotExist:
            raise ValidationError("Proposed sponsor does not exist.")

    # 4. A member cannot sponsor itself.
    if (
        member is not None
        and proposed_sponsor is not None
        and member.pk == proposed_sponsor.pk
    ):
        raise ValidationError("A member cannot be their own sponsor.")

    # 5. Check whether the proposed sponsor is a descendant.
    if member is not None and proposed_sponsor is not None:

        current = proposed_sponsor
        visited = set()

        while current is not None:

            if current.pk in visited:
                raise ValidationError(
                    "An existing cycle was detected in the hierarchy."
                )

            visited.add(current.pk)

            if current.pk == member.pk:
                raise ValidationError(
                    "A member cannot be sponsored by one of their descendants."
                )

            current = current.sponsor

    # 6. Calculate the member's new depth.
    new_member_depth = (
        proposed_sponsor.tree_depth + 1
        if proposed_sponsor is not None
        else 0
    )

    # 7. Check the proposed member depth.
    if new_member_depth > max_depth:
        raise ValidationError(
            f"Maximum hierarchy depth is {max_depth}."
        )

    # 8. Check the deepest descendant after moving the member.
    if member is not None:

        deepest_descendant = (
            MemberProfile.objects
            .filter(tree_path__startswith=member.tree_path)
            .order_by("-tree_depth")
            .first()
        )

        if deepest_descendant is not None:

            subtree_height = (
                deepest_descendant.tree_depth - member.tree_depth
            )

            new_deepest_depth = new_member_depth + subtree_height

            if new_deepest_depth > max_depth:
                raise ValidationError(
                    "Moving this member would exceed the maximum "
                    f"hierarchy depth of {max_depth}."
                )

@transaction.atomic
def create_member(
    user_data: dict,
    profile_data: dict,
    password: str,
    sponsor: MemberProfile | None = None,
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
        "membership_status",
        "approved_by",
        "approved_at",
        "created_at",
        "updated_at",
    }

    if protected_profile_fields.intersection(profile_data):
        raise ValidationError(
            "Profile data contains protected fields."
        )

    # 4. Lock and validate sponsor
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

    # 5. Validate hierarchy
    validate_member_hierarchy(
        member=None,
        proposed_sponsor=sponsor,
        max_depth=MAX_TREE_DEPTH,
    )

    # 6. Calculate tree depth
    tree_depth = (
        sponsor.tree_depth + 1
        if sponsor is not None
        else 0
    )

    # 7. Create User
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

    # 8. Generate referral code
    referral_code = generate_referral_code()

    # 9. Create MemberProfile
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

    wallet = create_wallet(member=member)

    # 10. Calculate Materialized Path
    if sponsor is None:
        member.tree_path = f"/{member.pk}/"
    else:
        member.tree_path = f"{sponsor.tree_path}{member.pk}/"

    member.save(update_fields=["tree_path"])

    return member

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
        member = (
            MemberProfile.objects
            .select_for_update()
            .select_related("sponsor")
            .get(pk=member.pk)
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

        if new_sponsor.approval_status != MemberProfile.ApprovalStatus.APPROVED:
            raise ValidationError(
                "New sponsor must be approved."
            )

        if new_sponsor.membership_status != MemberProfile.MembershipStatus.ACTIVE:
            raise ValidationError(
                "New sponsor must have an active membership."
            )

    # 4. Prevent unnecessary changes
    old_sponsor = member.sponsor

    if old_sponsor == new_sponsor:
        raise ValidationError(
            "Member already has this sponsor."
        )

    # 5. Lock entire subtree
    old_path = member.tree_path
    old_depth = member.tree_depth

    descendants = list(
        MemberProfile.objects
        .select_for_update()
        .filter(tree_path__startswith=old_path)
        .order_by("tree_depth", "pk")
    )

    if not descendants or descendants[0].pk != member.pk:
        raise ValidationError(
            "Member tree structure is inconsistent."
        )

    # 6. Validate proposed hierarchy
    validate_member_hierarchy(
        member=member,
        proposed_sponsor=new_sponsor,
        max_depth=MAX_TREE_DEPTH,
    )

    # 7. Calculate new base path and depth
    if new_sponsor is None:
        new_base_path = f"/{member.pk}/"
        new_base_depth = 0

    else:
        new_base_path = f"{new_sponsor.tree_path}{member.pk}/"
        new_base_depth = new_sponsor.tree_depth + 1

    # 8. Update paths and depths
    for item in descendants:

        relative_path = item.tree_path[len(old_path):]

        item.tree_path = new_base_path + relative_path

        item.tree_depth = (
            new_base_depth + (item.tree_depth - old_depth)
        )

        if item.pk == member.pk:
            item.sponsor = new_sponsor

        max_length = item._meta.get_field("tree_path").max_length

        if len(item.tree_path) > max_length:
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

    # 9. Create change log
    log = SponsorChangeLog.objects.create(
        member=member,
        old_sponsor=old_sponsor,
        new_sponsor=new_sponsor,
        old_tree_path=old_path,
        new_tree_path=new_base_path,
        changed_by=actor,
        reason=reason,
        effective_from=effective_from,
    )

    return log

@transaction.atomic
def activate_member(
    member: MemberProfile,
    actor: User,
    reason: str | None = None,
) -> MemberProfile:
    """
    Activate a member's membership.

    Only approved members can be activated.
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

    # 3. Check approval status
    if member.approval_status != MemberProfile.ApprovalStatus.APPROVED:
        raise ValidationError(
            "Only approved members can be activated."
        )

    # 4. Prevent unnecessary changes
    if member.membership_status == MemberProfile.MembershipStatus.ACTIVE:
        raise ValidationError("Member is already active.")

    # 5. Activate membership
    member.membership_status = MemberProfile.MembershipStatus.ACTIVE

    member.save(
        update_fields=["membership_status", "updated_at"]
    )

    return member

@transaction.atomic
def deactivate_member(
    member: MemberProfile,
    actor: User,
    reason: str | None = None,
) -> MemberProfile:
    """
    Deactivate a member's membership.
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

    # 3. Prevent unnecessary changes
    if member.membership_status == MemberProfile.MembershipStatus.INACTIVE:
        raise ValidationError("Member is already inactive.")

    # 4. Deactivate membership
    member.membership_status = MemberProfile.MembershipStatus.INACTIVE

    member.save(
        update_fields=["membership_status", "updated_at"]
    )

    return member




