from typing import TypedDict

import secrets
from decimal import Decimal
from typing import TypedDict

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone

from .models import Order, OrderItem
from Product.models import Product
from CustomerContact.models import CustomerContact
from CustomerContact.services import validate_customer_ownership
from django.contrib.auth import get_user_model

User = get_user_model()


class OrderItemInput(TypedDict):
    product_id: int
    quantity: int


@transaction.atomic
def create_order(
    member: User,
    customer_contact: CustomerContact,
    items: list[OrderItemInput],
    payment_method: str,
    actor: User,
) -> Order:

    # 1. Validate inputs

    if not items:
        raise ValidationError("Order must contain at least one item.")

    if payment_method not in Order.PaymentMethod.values:
        raise ValidationError("Invalid payment method.")

    product_ids = []
    quantities = {}

    for item in items:
        product_id = item["product_id"]
        quantity = item["quantity"]

        if (
            not isinstance(product_id, int)
            or isinstance(product_id, bool)
            or product_id <= 0
        ):
            raise ValidationError("Invalid product ID.")

        if (
            not isinstance(quantity, int)
            or isinstance(quantity, bool)
            or quantity <= 0
        ):
            raise ValidationError("Quantity must be a positive integer.")

        product_ids.append(product_id)
        quantities[product_id] = quantity

    if len(product_ids) != len(set(product_ids)):
        raise ValidationError(
            "A product cannot appear more than once in an order."
        )

    # 2. Validate customer ownership

    validate_customer_ownership(
        customer_contact=customer_contact,
        member=member,
    )

    # 3. Retrieve and lock products

    products = Product.objects.select_for_update().filter(
        pk__in=product_ids,
        is_active=True,
    )

    products_by_id = {
        product.pk: product
        for product in products
    }

    if len(products_by_id) != len(product_ids):
        raise ValidationError(
            "One or more products do not exist or are inactive."
        )

    # 4. Calculate order totals

    total_member_price = Decimal("0.00")
    total_retail_price = Decimal("0.00")
    total_profit = Decimal("0.00")
    total_bv = Decimal("0.00")

    order_items_data = []

    for product_id in product_ids:

        product = products_by_id[product_id]
        quantity = quantities[product_id]

        unit_member_price = product.member_price
        unit_retail_price = product.retail_price
        unit_profit = unit_retail_price - unit_member_price
        unit_bv = product.bv

        item_total_member = unit_member_price * quantity
        item_total_retail = unit_retail_price * quantity
        item_total_profit = unit_profit * quantity
        item_total_bv = unit_bv * quantity

        total_member_price += item_total_member
        total_retail_price += item_total_retail
        total_profit += item_total_profit
        total_bv += item_total_bv

        # Product historical snapshot

        product_snapshot = {
            "name": product.name,
            "sku": product.sku,
            "description": product.description,
            "member_price": str(unit_member_price),
            "retail_price": str(unit_retail_price),
            "bv": str(unit_bv),
        }

        order_items_data.append({
            "product": product,
            "quantity": quantity,

            "unit_member_price": unit_member_price,
            "unit_retail_price": unit_retail_price,
            "unit_profit": unit_profit,
            "unit_bv": unit_bv,

            "total_member_price": item_total_member,
            "total_retail_price": item_total_retail,
            "total_profit": item_total_profit,
            "total_bv": item_total_bv,

            "product_snapshot": product_snapshot,
        })

    # 5. Determine profit settlement method

    profit_settlement_method = {
        Order.PaymentMethod.WALLET:
            Order.ProfitSettlementMethod.EXTERNAL,

        Order.PaymentMethod.PUBLIC_MOCK_LINK:
            Order.ProfitSettlementMethod.WALLET,
    }[payment_method]

    # 6. Create Order with unique order number

    order = None

    for attempt in range(5):

        order_number = generate_order_number()

        try:
            with transaction.atomic():
                order = Order.objects.create(
                    order_number=order_number,
                    member=member.member_profile,
                    customer=customer_contact,

                    payment_method=payment_method,
                    profit_settlement_method=profit_settlement_method,

                    total_member_price=total_member_price,
                    total_retail_price=total_retail_price,
                    total_profit=total_profit,
                    total_bv=total_bv,

                    recipient_name=customer_contact.full_name,
                    recipient_phone=customer_contact.phone_number,
                    shipping_address=customer_contact.address,
                    shipping_postal_code=customer_contact.postal_code,
                )

            break

        except IntegrityError:
            if attempt == 4:
                raise ValidationError(
                    "Could not generate a unique order number."
                )

    # 7. Create OrderItems

    OrderItem.objects.bulk_create([
        OrderItem(
            order=order,
            **item_data,
        )
        for item_data in order_items_data
    ])

    return order

#===================== Start new Part =============================================


from decimal import Decimal
from django.utils import timezone
import secrets

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Sum

from .models import Order, OrderItem
from Product.models import Product
from CustomerContact.services import validate_customer_ownership


#✅
@transaction.atomic
def calculate_order_totals(
    order: Order,
    save: bool = False,
) -> dict:

    if order.pk is None:
        raise ValidationError("Order must be saved before calculating totals.")

    totals = order.items.aggregate(
        total_member_price=Sum("total_member_price"),
        total_retail_price=Sum("total_retail_price"),
        total_profit=Sum("total_profit"),
        total_bv=Sum("total_bv"),
    )

    # Replace None with Decimal zero when the order has no items.
    totals = {
        key: value if value is not None else Decimal("0.00")
        for key, value in totals.items()
    }

    if save:
        order.total_member_price = totals["total_member_price"]
        order.total_retail_price = totals["total_retail_price"]
        order.total_profit = totals["total_profit"]
        order.total_bv = totals["total_bv"]

        order.save(update_fields=[
            "total_member_price",
            "total_retail_price",
            "total_profit",
            "total_bv",
            "updated_at",
        ])

    return totals

#✅
def validate_order(
    order: Order,
    require_items: bool = True,
    check_product_availability: bool = True,
) -> bool:

    if order.pk is None:
        raise ValidationError("Order must be saved before validation.")

    if require_items and not order.items.exists():
        raise ValidationError("Order must contain at least one item.")

    if order.status != Order.Status.PENDING:
        raise ValidationError("Only pending orders can be validated.")

    if check_product_availability:
        unavailable_products = order.items.filter(
            product__is_active=False
        ).values_list("product__name", flat=True)

        unavailable_products = list(unavailable_products)

        if unavailable_products:
            raise ValidationError(
                f"These products are unavailable: "
                f"{', '.join(unavailable_products)}"
            )

    return True

#✅
def generate_order_number() -> str:
    date_part = timezone.localdate().strftime("%Y%m%d")
    random_part = secrets.randbelow(10000)

    return f"ORD-{date_part}-{random_part:04d}"

#✅
@transaction.atomic
def create_order(
    member,
    customer_contact,
    items: list[dict],
    payment_method: str,
    actor,
    referral_code: str | None = None,
    notes: str | None = None,
) -> Order:

    if not items:
        raise ValidationError("Order must contain at least one item.")

    if payment_method not in Order.PaymentMethod.values:
        raise ValidationError("Invalid payment method.")

    # Verify customer ownership.
    validate_customer_ownership(
        customer_contact=customer_contact,
        member=member,
    )

    # Determine profit settlement method.
    settlement_methods = {
        Order.PaymentMethod.WALLET: Order.ProfitSettlementMethod.EXTERNAL,
        Order.PaymentMethod.PUBLIC_MOCK_LINK: Order.ProfitSettlementMethod.WALLET,
    }

    # Create order.
    order = None

    for attempt in range(5):
        try:
            with transaction.atomic():
                order = Order.objects.create(
                    order_number=generate_order_number(),
                    member=member.member_profile,
                    customer=customer_contact,
                    status=Order.Status.PENDING,
                    payment_method=payment_method,
                    profit_settlement_method=settlement_methods[payment_method],
                    total_member_price=0,
                    total_retail_price=0,
                    total_profit=0,
                    total_bv=0,
                    recipient_name=customer_contact.full_name,
                    recipient_phone=customer_contact.phone_number,
                    shipping_address=customer_contact.address,
                    shipping_postal_code=customer_contact.postal_code,
                )

            break

        except IntegrityError:
            if attempt == 4:
                raise ValidationError(
                    "Could not generate a unique order number."
                )

    # Add order items through the shared service.
    for item in items:
        add_order_item(
            order=order,
            product=item["product"],
            quantity=item["quantity"],
            actor=actor,
        )

    # Calculate and save order totals.
    calculate_order_totals(order=order, save=True)

    return order

#✅
@transaction.atomic
def add_order_item(
    order: Order,
    product,
    quantity: int,
    actor,
) -> OrderItem:

    # Only pending orders can be modified.
    if order.status != Order.Status.PENDING:
        raise ValidationError(
            "Items can only be added to pending orders."
        )

    # Validate quantity.
    if isinstance(quantity, bool) or not isinstance(quantity, int) or quantity <= 0:
        raise ValidationError("Quantity must be a positive integer.")

    # Lock and retrieve the product.
    try:
        product = type(product).objects.select_for_update().get(
            pk=product.pk,
            is_active=True,
        )
    except type(product).DoesNotExist:
        raise ValidationError("Product does not exist or is inactive.")

    # Prevent duplicate products in the same order.
    if OrderItem.objects.filter(
        order=order,
        product=product,
    ).exists():
        raise ValidationError(
            "This product already exists in the order."
        )

    # Read trusted financial values from the database.
    unit_member_price = product.member_price
    unit_retail_price = product.retail_price
    unit_bv = product.bv

    unit_profit = unit_retail_price - unit_member_price

    # Calculate item totals.
    total_member_price = unit_member_price * quantity
    total_retail_price = unit_retail_price * quantity
    total_profit = unit_profit * quantity
    total_bv = unit_bv * quantity

    # Snapshot historical product information.
    product_snapshot = {
        "name": product.name,
        "sku": product.sku,
        "description": product.description,
        "member_price": str(unit_member_price),
        "retail_price": str(unit_retail_price),
        "bv": str(unit_bv),
    }

    # Create order item.
    order_item = OrderItem.objects.create(
        order=order,
        product=product,
        quantity=quantity,
        unit_member_price=unit_member_price,
        unit_retail_price=unit_retail_price,
        unit_profit=unit_profit,
        unit_bv=unit_bv,
        total_member_price=total_member_price,
        total_retail_price=total_retail_price,
        total_profit=total_profit,
        total_bv=total_bv,
        product_snapshot=product_snapshot,
    )

    # Recalculate order totals.
    calculate_order_totals(order=order, save=True)

    return order_item

#✅
@transaction.atomic
def update_order_item(
    order_item: OrderItem,
    actor,
    quantity: int | None = None,
    product: Product | None = None,
) -> OrderItem:

    # Lock and retrieve the order item.
    try:
        order_item = OrderItem.objects.select_for_update().select_related(
            "order"
        ).get(pk=order_item.pk)
    except OrderItem.DoesNotExist:
        raise ValidationError("Order item does not exist.")

    order = order_item.order

    # Only pending orders can be modified.
    if order.status != Order.Status.PENDING:
        raise ValidationError(
            "Items can only be modified in pending orders."
        )

    # Validate quantity.
    if quantity is not None:
        if isinstance(quantity, bool) or not isinstance(quantity, int) or quantity <= 0:
            raise ValidationError("Quantity must be a positive integer.")
    else:
        quantity = order_item.quantity

    # Use existing product if no replacement is provided.
    if product is None:
        product = order_item.product

    # Lock and retrieve the product.
    try:
        product = Product.objects.select_for_update().get(
            pk=product.pk,
            is_active=True,
        )
    except Product.DoesNotExist:
        raise ValidationError("Product does not exist or is inactive.")

    # Prevent duplicate products in the same order.
    if OrderItem.objects.filter(
        order=order,
        product=product,
    ).exclude(pk=order_item.pk).exists():
        raise ValidationError(
            "This product already exists in the order."
        )

    # Read current product prices.
    unit_member_price = product.member_price
    unit_retail_price = product.retail_price
    unit_bv = product.bv
    unit_profit = unit_retail_price - unit_member_price

    # Recalculate item totals.
    order_item.product = product
    order_item.quantity = quantity

    order_item.unit_member_price = unit_member_price
    order_item.unit_retail_price = unit_retail_price
    order_item.unit_profit = unit_profit
    order_item.unit_bv = unit_bv

    order_item.total_member_price = unit_member_price * quantity
    order_item.total_retail_price = unit_retail_price * quantity
    order_item.total_profit = unit_profit * quantity
    order_item.total_bv = unit_bv * quantity

    # Update product snapshot.
    order_item.product_snapshot = {
        "name": product.name,
        "sku": product.sku,
        "description": product.description,
        "member_price": str(unit_member_price),
        "retail_price": str(unit_retail_price),
        "bv": str(unit_bv),
    }

    order_item.save()

    # Recalculate order totals.
    calculate_order_totals(order=order, save=True)

    return order_item





