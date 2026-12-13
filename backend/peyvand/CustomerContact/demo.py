
from faker import Faker
from django.contrib.auth import get_user_model

from .models import CustomerContact
from .services import create_customer_contact


User = get_user_model()


def create_demo_customer_contacts() -> dict:
    fake = Faker("fa_IR")
    fake.seed_instance(20261213)

    members = (
        User.objects
        .filter(
            role=User.Role.MEMBER,
            member_profile__isnull=False,
        )
        .select_related("member_profile")
        .order_by("date_joined", "pk")
    )

    created_count = 0
    skipped_count = 0

    for member_index, member in enumerate(members, start=1):

        for customer_index in range(1, 4):

            sequence = (member_index - 1) * 3 + customer_index

            # Deterministic phone number
            phone_number = f"+98935{sequence:07d}"

            # Prevent duplicate customers
            exists = CustomerContact.objects.filter(
                member=member.member_profile,
                phone_number=phone_number,
            ).exists()

            if exists:
                skipped_count += 1
                continue

            customer_data = {
                "full_name": fake.name(),
                "phone_number": phone_number,
                "address": fake.address(),
                "postal_code": f"{1000000000 + sequence:010d}",
            }

            create_customer_contact(
                member=member,
                customer_data=customer_data,
            )

            created_count += 1

    return {
        "created": created_count,
        "skipped": skipped_count,
    }
