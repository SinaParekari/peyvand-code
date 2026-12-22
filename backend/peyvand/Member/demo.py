
import random

from faker import Faker
from django.contrib.auth import get_user_model
from django.db import transaction

from .models import MemberProfile
from .services import create_member


User = get_user_model()
fake = Faker("fa_IR")

DEMO_MEMBER_COUNT = 30
DEMO_PASSWORD = "Demo@12345"

MAX_TREE_DEPTH = 10


@transaction.atomic
def seed_demo_members(count=DEMO_MEMBER_COUNT):
    """
    Create demo members and their Unilevel referral network.
    Safe to run multiple times.
    """

    random.seed(42)
    Faker.seed(42)

    created_members = []

    for index in range(1, count + 1):

        # Use deterministic phone numbers (disjoint from user/demo.py staff 0001-0005 & base users 1001-1030).
        phone_number = f"+98912000{2000 + index:04d}"

        # Skip members that already exist.
        existing_member = MemberProfile.objects.filter(
            user__phone_number=phone_number
        ).first()

        if existing_member:
            if (
                existing_member.approval_status
                == MemberProfile.ApprovalStatus.APPROVED
                and existing_member.membership_status
                == MemberProfile.MembershipStatus.ACTIVE
            ):
                created_members.append(existing_member)

            continue

        # Prevent conflicts with an existing non-member user.
        if User.objects.filter(phone_number=phone_number).exists():
            raise ValueError(
                f"User with phone number {phone_number} already exists "
                "but has no MemberProfile."
            )

        # Generate personal information.
        user_data = {
            "phone_number": phone_number,
            "first_name": fake.first_name(),
            "last_name": fake.last_name(),
            "email": f"member{index}@pey vand.test".replace(" ", ""),
        }

        profile_data = {}

        # Select an approved sponsor with an available depth.
        eligible_sponsors = [
            member
            for member in created_members
            if member.tree_depth < MAX_TREE_DEPTH
        ]

        sponsor = (
            random.choice(eligible_sponsors)
            if eligible_sponsors
            else None
        )

        # Create the member through the service layer.
        member = create_member(
            user_data=user_data,
            profile_data=profile_data,
            password=DEMO_PASSWORD,
            sponsor=sponsor,
        )

        # Demo-only approval.
        # In production, approval must go through an approval service.
        member.approval_status = MemberProfile.ApprovalStatus.APPROVED
        member.save(update_fields=["approval_status"])

        created_members.append(member)

    return created_members
