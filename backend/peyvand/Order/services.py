#===================== Start new Part =============================================


from decimal import Decimal
import logging
from django.utils import timezone
import secrets

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Sum

from Payment.models import Payment
from Payment.services import create_payment_attempt, initiate_order_payment
from .models import Order, OrderItem
from Product.models import Product
from History.services import record_order_status_history
from CustomerContact.services import validate_customer_ownership
from Wallet.models import Wallet, LedgerEntry
from Wallet.services import credit_wallet, debit_wallet, get_member_wallet

from datetime import datetime
from django.utils import timezone
from django.contrib.auth import get_user_model

from History.services import change_order_status

User = get_user_model()
logger = logging.getLogger(__name__)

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

    record_order_status_history(
        order=order,
        previous_status=None,
        new_status=Order.Status.PENDING,
        changed_by=actor,
        reason="Order created",
    )

    logger.info(
        "order.created order_id=%s order_number=%s member_id=%s "
        "payment_method=%s items=%s total_member=%s total_retail=%s "
        "total_bv=%s actor_id=%s",
        order.pk,
        order.order_number,
        order.member_id,
        order.payment_method,
        len(items),
        order.total_member_price,
        order.total_retail_price,
        order.total_bv,
        getattr(actor, "pk", None),
    )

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


@transaction.atomic
def mark_order_processing(
    order: Order,
    actor: User,
) -> Order:

    try:
        order = Order.objects.select_for_update().get(pk=order.pk)
    except Order.DoesNotExist:
        raise ValidationError("Order does not exist.")

    if order.status != Order.Status.PAID:
        raise ValidationError(
            "Only paid orders can be marked as processing."
        )

    order = change_order_status(
        order=order,
        new_status=Order.Status.PROCESSING,
        actor=actor,
        reason="Order moved to processing.",
    )

    from Notification.services import notify_order_processing
    notify_order_processing(order=order)

    logger.info(
        "order.processing order_id=%s order_number=%s actor_id=%s",
        order.pk,
        order.order_number,
        getattr(actor, "pk", None),
    )

    return order


@transaction.atomic
def mark_order_shipped(
    order: Order,
    actor: User,
    tracking_code: str | None = None,
    shipped_at: datetime | None = None,
) -> Order:

    try:
        order = Order.objects.select_for_update().get(pk=order.pk)
    except Order.DoesNotExist:
        raise ValidationError("Order does not exist.")

    if order.status != Order.Status.PROCESSING:
        raise ValidationError(
            "Only processing orders can be marked as shipped."
        )

    shipped_at = shipped_at or timezone.now()
    update_fields = ["shipped_at", "updated_at"]
    order.shipped_at = shipped_at

    if tracking_code is not None:
        cleaned_code = tracking_code.strip()
        if cleaned_code:
            order.tracking_code = cleaned_code
            update_fields.append("tracking_code")

    order.save(update_fields=update_fields)

    metadata = {"shipped_at": shipped_at.isoformat()}
    if order.tracking_code:
        metadata["tracking_code"] = order.tracking_code

    order = change_order_status(
        order=order,
        new_status=Order.Status.SHIPPED,
        actor=actor,
        reason="Order shipped to customer.",
        metadata=metadata,
    )

    from Notification.services import notify_order_shipped
    notify_order_shipped(order=order)

    logger.info(
        "order.shipped order_id=%s order_number=%s tracking_code=%s actor_id=%s",
        order.pk,
        order.order_number,
        order.tracking_code or "-",
        getattr(actor, "pk", None),
    )

    return order


@transaction.atomic
def mark_order_delivered(
    order: Order,
    actor: User,
    delivered_at: datetime | None = None,
) -> Order:

    try:
        order = Order.objects.select_for_update().get(pk=order.pk)
    except Order.DoesNotExist:
        raise ValidationError("Order does not exist.")

    if order.status != Order.Status.SHIPPED:
        raise ValidationError(
            "Only shipped orders can be marked as delivered."
        )

    delivered_at = delivered_at or timezone.now()

    order.delivered_at = delivered_at
    order.save(update_fields=["delivered_at", "updated_at"])

    order = change_order_status(
        order=order,
        new_status=Order.Status.DELIVERED,
        actor=actor,
        reason="Order delivered successfully.",
        metadata={
            "delivered_at": delivered_at.isoformat(),
        },
    )

    # Settle retail profit after successful delivery.
    settle_order_retail_profit(
        order=order,
        actor=actor,
    )

    from Notification.services import notify_order_delivered
    notify_order_delivered(order=order)

    logger.info(
        "order.delivered order_id=%s order_number=%s actor_id=%s",
        order.pk,
        order.order_number,
        getattr(actor, "pk", None),
    )

    return order

@transaction.atomic
def cancel_order(
    order: Order,
    actor: User,
    reason: str,
) -> Order:

    # Validate cancellation reason.
    if not reason or not reason.strip():
        raise ValidationError("Cancellation reason is required.")

    # Lock and retrieve the order.
    try:
        order = Order.objects.select_for_update().get(pk=order.pk)
    except Order.DoesNotExist:
        raise ValidationError("Order does not exist.")

    # Change status and record history.
    order = change_order_status(
        order=order,
        new_status=Order.Status.CANCELLED,
        actor=actor,
        reason=reason.strip(),
        metadata={
            "cancelled_at": timezone.now().isoformat(),
        },
    )

    # Save cancellation timestamp.
    order.cancelled_at = timezone.now()
    order.save(update_fields=["cancelled_at", "updated_at"])

    from Notification.services import notify_order_cancelled
    notify_order_cancelled(order=order, reason=reason)

    clean_reason = " ".join(reason.split())[:120]
    logger.warning(
        "order.cancelled order_id=%s order_number=%s actor_id=%s reason=%r",
        order.pk,
        order.order_number,
        getattr(actor, "pk", None),
        clean_reason,
    )

    return order

@transaction.atomic
def settle_order_retail_profit(
    order: Order,
    actor=None,
) -> Order:

    order = Order.objects.select_for_update().get(pk=order.pk)

    if order.status != Order.Status.DELIVERED:
        raise ValidationError(
            "Only delivered orders can have their retail profit settled."
        )

    if order.profit_settlement_method == Order.ProfitSettlementMethod.EXTERNAL:
        return order

    if order.profit_settlement_method == Order.ProfitSettlementMethod.WALLET:

        if order.total_profit <= 0:
            return order

        profit_key = f"{LedgerEntry.SourceType.RETAIL_PROFIT}:{order.pk}:CREDIT"
        if LedgerEntry.objects.filter(idempotency_key=profit_key).exists():
            logger.info(
                "order.retail_profit_skipped order_id=%s order_number=%s "
                "reason=already_settled",
                order.pk,
                order.order_number,
            )
            return order

        wallet = get_member_wallet(
            member=order.member,
            create_if_missing=True,
        )

        if not wallet.is_active:
            logger.warning(
                "order.retail_profit_failed order_id=%s order_number=%s "
                "member_id=%s reason=wallet_inactive",
                order.pk,
                order.order_number,
                order.member_id,
            )
            raise ValidationError("Member wallet is inactive.")

        credit_wallet(
            wallet=wallet,
            amount=order.total_profit,
            source_type=LedgerEntry.SourceType.RETAIL_PROFIT,
            source_id=order.pk,
            description=f"Retail profit for order {order.order_number}",
            actor=actor,
        )

        from Notification.services import notify_retail_profit_credited
        notify_retail_profit_credited(order=order, amount=order.total_profit)

        logger.info(
            "order.retail_profit_settled order_id=%s order_number=%s "
            "member_id=%s amount=%s actor_id=%s",
            order.pk,
            order.order_number,
            order.member_id,
            order.total_profit,
            getattr(actor, "pk", None),
        )

        return order

    raise ValidationError("Invalid profit settlement method.")

@transaction.atomic
def submit_order(
    order: Order,
    actor=None,
    gateway: str = "ZIBAL",
    return_url: str | None = None,
) -> dict:

    # Lock and retrieve order
    try:
        order = Order.objects.select_for_update().get(pk=order.pk)
    except Order.DoesNotExist:
        raise ValidationError("Order does not exist.")

    # Validate order
    validate_order(
        order=order,
        require_items=True,
        check_product_availability=True,
    )

    # Wallet payment
    if order.payment_method == Order.PaymentMethod.WALLET:

        # Validate actor
        if actor is None or actor.pk != order.member.user_id:
            raise ValidationError(
                "Only the order owner can pay using their wallet."
            )

        # Create payment attempt
        payment = create_payment_attempt(
            amount=order.total_member_price,
            payment_method=Payment.PaymentMethod.WALLET,
            order=order,
            payer=actor,
            idempotency_key=f"ORDER:{order.pk}:WALLET_PAYMENT",
        )

        if payment.status != Payment.Status.PENDING:
            raise ValidationError(
                "This wallet payment attempt is not pending."
            )

        # Lock wallet
        try:
            wallet = Wallet.objects.select_for_update().get(
                member=order.member
            )
        except Wallet.DoesNotExist:
            raise ValidationError("Member wallet does not exist.")

        if not wallet.is_active:
            raise ValidationError("Member wallet is inactive.")

        # Debit wallet
        debit_wallet(
            wallet=wallet,
            amount=order.total_member_price,
            source_type=LedgerEntry.SourceType.ORDER_PAYMENT,
            source_id=order.pk,
            description=f"Payment for order {order.order_number}",
            actor=actor,
        )

        # Mark payment as successful
        paid_at = timezone.now()

        payment.status = Payment.Status.SUCCESS
        payment.paid_at = paid_at
        payment.save(update_fields=["status", "paid_at"])

        # Update order payment timestamp
        order.paid_at = paid_at
        order.save(update_fields=["paid_at", "updated_at"])

        # Change order status and record history
        order = change_order_status(
            order=order,
            new_status=Order.Status.PAID,
            actor=actor,
            reason="Order paid successfully using wallet.",
            metadata={
                "payment_id": payment.pk,
                "payment_method": Payment.PaymentMethod.WALLET,
            },
        )

        logger.info(
            "order.paid_wallet order_id=%s order_number=%s payment_id=%s "
            "member_id=%s amount=%s actor_id=%s",
            order.pk,
            order.order_number,
            payment.pk,
            order.member_id,
            order.total_member_price,
            getattr(actor, "pk", None),
        )

        return {
            "payment": payment,
            "payment_url": None,
            "track_id": None,
        }

    # Online payment
    elif order.payment_method == Order.PaymentMethod.PUBLIC_MOCK_LINK:

        if not return_url:
            raise ValidationError(
                "A return URL is required for online payments."
            )

        result = initiate_order_payment(
            order=order,
            gateway=gateway,
            payer=order.customer,
            return_url=return_url,
        )

        logger.info(
            "order.payment_initiated order_id=%s order_number=%s gateway=%s "
            "track_id=%s amount=%s actor_id=%s",
            order.pk,
            order.order_number,
            gateway,
            result.get("track_id"),
            order.total_retail_price,
            getattr(actor, "pk", None),
        )

        return result

    raise ValidationError("Unsupported order payment method.")

#TODO : funcs we need : check order volume eligibility


