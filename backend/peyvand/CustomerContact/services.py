from decimal import Decimal
from django.db.models import Value

from django.core.exceptions import PermissionDenied
from django.contrib.auth import get_user_model
from django.db.models.functions import Coalesce
from rest_framework.exceptions import NotFound

from Order.models import Order
from .models import CustomerContact
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from Member.models import MemberProfile
from django.db.models import Q, Sum
from django.db.models import Count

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

    queryset = queryset.annotate(
        orders_count=Count("orders")
    )

    # Search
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
        "city",
        "postal_code",
        "email",
        "note",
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
        "city",
        "postal_code",
        "email",
        "note",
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

def get_member_customer_detail(
    member: User,
    customer_id: int,
) -> CustomerContact:

    paid_statuses = [
        Order.Status.PAID,
        Order.Status.PROCESSING,
        Order.Status.SHIPPED,
        Order.Status.DELIVERED,
    ]

    try:
        customer = (
            CustomerContact.objects
            .filter(
                member__user=member,
                pk=customer_id,
            )
            .annotate(
                total_orders=Count("orders", distinct=True),
                total_purchase_value=Coalesce(
                    Sum(
                        "orders__total_retail_price",
                        filter=Q(orders__status__in=paid_statuses),
                    ),
                    Value(Decimal("0.00")),
                ),
            )
            .get()
        )

    except CustomerContact.DoesNotExist:
        raise NotFound("Customer not found.")

    return customer

def get_member_customer_orders(
    member: User,
    customer_id: int,
):
    customer = CustomerContact.objects.filter(
        pk=customer_id,
        member__user=member,
    ).first()

    if customer is None:
        raise NotFound("Customer not found.")

    return Order.objects.filter(
        customer=customer,
        member__user=member,
    ).order_by("-created_at")