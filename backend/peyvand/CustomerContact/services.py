from django.core.exceptions import PermissionDenied
from django.contrib.auth import get_user_model
from .models import CustomerContact
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from Member.models import MemberProfile
from django.db.models import Q


User = get_user_model()


def validate_customer_ownership(
    customer_contact: CustomerContact,
    member: User,
) -> None:

    if customer_contact.member.user_id != member.pk:
        raise PermissionDenied(
            "You do not have permission to access this customer."
        )

def get_member_customers(
    member: User,
    search: str | None = None,
    limit: int | None = None,
    offset: int = 0,
):
    queryset = CustomerContact.objects.filter(
        member__user=member,
    )

    # Search
    #TODO : i don't know if we need this or we should implement it in view , also we don't know which fields searchable
    if search:
        queryset = queryset.filter(
            Q(full_name__icontains=search)
            | Q(phone_number__icontains=search)
        )

    # Ordering
    queryset = queryset.order_by("-created_at")

    # Pagination
    if limit is not None:
        queryset = queryset[offset:offset + limit]
    elif offset:
        queryset = queryset[offset:]

    return queryset

def update_customer_contact(
    customer_contact: CustomerContact,
    data: dict,
    actor: User,
) -> CustomerContact:

    # 1. Check ownership
    #TODO : we can check validation(authorization) in view service too, I think it's better because we can give perms to admin and owner member
    validate_customer_ownership(
        customer_contact=customer_contact,
        member=actor,
    )

    # 2. Allowed fields
    allowed_fields = {
        "full_name",
        "phone_number",
        "address",
        "postal_code",
    }

    # 3. Reject unsupported fields
    invalid_fields = set(data.keys()) - allowed_fields

    if invalid_fields:
        raise ValidationError(
            f"These fields cannot be updated: {', '.join(invalid_fields)}"
        )

    # 4. Apply changes
    for field, value in data.items():
        setattr(customer_contact, field, value)

    # 5. Validate model fields and constraints
    customer_contact.full_clean()

    # 6. Save changes
    customer_contact.save(
        update_fields=[*data.keys(), "updated_at"]
    )

    return customer_contact

@transaction.atomic
def create_customer_contact(
    member: User,
    customer_data: dict,
) -> CustomerContact:

    # 1. Prevent changing ownership through customer_data
    allowed_fields = {
        "full_name",
        "phone_number",
        "address",
        "postal_code",
    }

    invalid_fields = set(customer_data.keys()) - allowed_fields

    if invalid_fields:
        raise ValidationError(
            f"Invalid fields: {', '.join(invalid_fields)}"
        )

    # 2. Get member profile
    try:
        member_profile = member.member_profile
    except MemberProfile.DoesNotExist:
        raise ValidationError(
            "This user does not have a member profile."
        )

    # 3. Create customer instance
    customer_contact = CustomerContact(
        member=member_profile,
        **customer_data,
    )

    # 4. Validate model fields and constraints
    customer_contact.full_clean()

    # 5. Save
    customer_contact.save()

    return customer_contact