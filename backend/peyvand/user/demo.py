
from django.db import transaction
from faker import Faker

from .models import User


fake = Faker()

DEMO_PASSWORD = "Demo@12345"

STAFF_USERS = [
    {
        "phone_number": "+989120000001",
        "first_name": "Sina",
        "last_name": "Admin",
        "role": User.Role.SUPER_ADMIN,
        "is_staff": True,
        "is_superuser": True,
    },
    {
        "phone_number": "+989120000002",
        "first_name": "Ali",
        "last_name": "Manager",
        "role": User.Role.MANAGER,
    },
    {
        "phone_number": "+989120000003",
        "first_name": "Reza",
        "last_name": "Manager",
        "role": User.Role.MANAGER,
    },
    {
        "phone_number": "+989120000004",
        "first_name": "Amir",
        "last_name": "Operator",
        "role": User.Role.OPERATOR,
    },
    {
        "phone_number": "+989120000005",
        "first_name": "Mohammad",
        "last_name": "Operator",
        "role": User.Role.OPERATOR,
    },
]


@transaction.atomic
def create_demo_users():

    created_count = 0

    # Create staff users
    for data in STAFF_USERS:

        phone_number = data["phone_number"]

        defaults = {
            **data,
            "is_active": True,
        }

        user, created = User.objects.update_or_create(
            phone_number=phone_number,
            defaults=defaults,
        )

        user.set_password(DEMO_PASSWORD)
        user.save(update_fields=["password"])

        if created:
            created_count += 1

    # Create 30 member users
    for i in range(1, 31):

        phone_number = f"+989120001{i:03d}"

        defaults = {
            "first_name": fake.first_name(),
            "last_name": fake.last_name(),
            "role": User.Role.MEMBER,
            "is_active": True,
            "is_staff": False,
            "is_superuser": False,
        }

        user, created = User.objects.update_or_create(
            phone_number=phone_number,
            defaults=defaults,
        )

        user.set_password(DEMO_PASSWORD)
        user.save(update_fields=["password"])

        if created:
            created_count += 1

    return created_count
