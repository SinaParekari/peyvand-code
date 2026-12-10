
import uuid

from django.db import models
from django.db.models import Q, F
from phonenumber_field.modelfields import PhoneNumberField


class Order(models.Model):

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PAID = "PAID", "Paid"
        PROCESSING = "PROCESSING", "Processing"
        SHIPPED = "SHIPPED", "Shipped"
        DELIVERED = "DELIVERED", "Delivered"
        CANCELLED = "CANCELLED", "Cancelled"
        FAILED = "FAILED", "Failed"

    class PaymentMethod(models.TextChoices):
        WALLET = "WALLET", "Wallet"
        PUBLIC_MOCK_LINK = "PUBLIC_MOCK_LINK", "Public Mock Link"

    class ProfitSettlementMethod(models.TextChoices):
        EXTERNAL = "EXTERNAL", "External"
        WALLET = "WALLET", "Wallet"

    #TODO : We will generate in service layer
    order_number = models.CharField(
        max_length=30,
        unique=True,
    )

    member = models.ForeignKey(
        "Member.MemberProfile",
        on_delete=models.PROTECT,
        related_name="orders",
    )

    customer = models.ForeignKey(
        "CustomerContact.CustomerContact",
        on_delete=models.PROTECT,
        related_name="orders",
    )

    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )

    payment_method = models.CharField(
        max_length=20,
        choices=PaymentMethod.choices,
    )

    profit_settlement_method = models.CharField(
        max_length=10,
        choices=ProfitSettlementMethod.choices,
    )

    public_payment_token = models.UUIDField(
        default=uuid.uuid4,
        unique=True,
        editable=False,
    )

    tracking_code = models.CharField(
        max_length=100,
        unique=True,
        null=True,
        blank=True,
    )

    #TODO : Create Cycles
    commission_cycle = models.ForeignKey(
        "Cycles.MonthlyCommissionCycle",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="orders",
    )

    total_member_price = models.DecimalField(
        max_digits=14,
        decimal_places=2,
    )

    total_retail_price = models.DecimalField(
        max_digits=14,
        decimal_places=2,
    )

    total_profit = models.DecimalField(
        max_digits=14,
        decimal_places=2,
    )

    total_bv = models.DecimalField(
        max_digits=14,
        decimal_places=2,
    )

    # Recipient snapshots
    recipient_name = models.CharField(
        max_length=150,
    )

    recipient_phone = PhoneNumberField(
        db_index=True,
    )

    shipping_address = models.TextField()

    shipping_postal_code = models.CharField(
        max_length=10,
    )

    paid_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    shipped_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    delivered_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    cancelled_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Order"
        verbose_name_plural = "Orders"
        ordering = ["-created_at"]

        constraints = [
            models.CheckConstraint(
                condition=Q(total_member_price__gte=0),
                name="order_member_price_gte_0",
            ),
            models.CheckConstraint(
                condition=Q(total_retail_price__gte=0),
                name="order_retail_price_gte_0",
            ),
            models.CheckConstraint(
                condition=Q(total_profit__gte=0),
                name="order_profit_gte_0",
            ),
            models.CheckConstraint(
                condition=Q(total_bv__gte=0),
                name="order_bv_gte_0",
            ),
            models.CheckConstraint(
                condition=Q(
                    total_profit=F("total_retail_price") - F("total_member_price")
                ),
                name="order_profit_matches_prices",
            ),
            models.CheckConstraint(
                condition=(
                    Q(
                        payment_method="WALLET",
                        profit_settlement_method="EXTERNAL",
                    )
                    | Q(
                        payment_method="PUBLIC_MOCK_LINK",
                        profit_settlement_method="WALLET",
                    )
                ),
                name="order_payment_profit_method_match",
            ),
        ]

    def __str__(self):
        return self.order_number

#TODO :
"""
### Service Layer Rules – PEYVAND

When implementing business logic in the Service Layer, always follow these rules:

1. **Customer Ownership Validation**
   - Before creating an order, verify that `order.customer.member == order.member`.
   - Never allow a member to create an order using another member's customer.
   - Do not rely only on ForeignKey relationships or frontend validation.

2. **Product Price and BV Snapshots**
   - Always retrieve product prices and BV directly from the database.
   - Never trust prices, BV, or calculated totals received from the frontend.
   - Calculate all order totals on the backend.
   - Store product name, SKU, member price, retail price, and BV as snapshots in OrderItem.
   - Historical order data must not change when the original product is updated.

3. **Commission Cycle Assignment**
   - Only include orders with `SHIPPED` or `DELIVERED` status and `commission_cycle=NULL` when closing a monthly commission cycle.
   - Perform cycle assignment and related calculations inside `transaction.atomic()`.
   - Lock eligible orders using `select_for_update()` before assigning them to a cycle.
   - Prevent an order from being assigned to multiple commission cycles, including during concurrent requests.
   - Never modify finalized commission records without an explicit correction or adjustment process.

4. **Order Number Generation**
   - Generate `order_number` in the Service Layer, not in the frontend.
   - Use a readable format such as `ORD-YYYYMMDD-XXXX`.
   - Enforce uniqueness at the database level.
   - Handle possible collisions and retry generation when necessary.

5. **Financial Calculation Rules**
   - Calculate all financial values on the backend using `Decimal`, never `float`.
   - Keep financial calculations centralized in the Service Layer.
   - Do not assume that `total_profit = total_retail_price - total_member_price` will remain valid if discounts, shipping costs, or other adjustments are introduced.
   - Preserve historical financial values through snapshots.

6. **General Service Layer Principles**
   - Use `transaction.atomic()` for operations involving multiple related database changes.
   - Use `select_for_update()` when concurrent operations could cause inconsistent financial or inventory data.
   - Keep business logic out of serializers, views, model `save()` methods, and signals.
   - Validate business rules before changing database state.
   - Raise clear, meaningful exceptions when an operation is invalid.
   - Keep each service function focused on one business operation.
"""


from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q


class OrderItem(models.Model):

    order = models.ForeignKey(
        "Order",
        on_delete=models.CASCADE,
        related_name="items",
    )

    product = models.ForeignKey(
        "Product.Product",
        on_delete=models.PROTECT,
        related_name="order_items",
    )

    quantity = models.PositiveIntegerField(
        validators=[MinValueValidator(1)],
    )

    # Unit price snapshots
    unit_member_price = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0"))],
    )

    unit_retail_price = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0"))],
    )

    unit_profit = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0"))],
    )

    unit_bv = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0"))],
    )

    # Total snapshots
    total_member_price = models.DecimalField(
        max_digits=16,
        decimal_places=2,
    )

    total_retail_price = models.DecimalField(
        max_digits=16,
        decimal_places=2,
    )

    total_profit = models.DecimalField(
        max_digits=16,
        decimal_places=2,
    )

    total_bv = models.DecimalField(
        max_digits=16,
        decimal_places=2,
    )

    product_snapshot = models.JSONField(default=dict)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["order", "product"],
                name="unique_product_per_order",
            ),

            models.CheckConstraint(
                condition=Q(quantity__gt=0),
                name="order_item_quantity_gt_zero",
            ),

            models.CheckConstraint(
                condition=Q(unit_member_price__gte=0),
                name="order_item_member_price_gte_zero",
            ),

            models.CheckConstraint(
                condition=Q(unit_retail_price__gte=F("unit_member_price")),
                name="order_item_retail_gte_member",
            ),

            models.CheckConstraint(
                condition=Q(unit_profit=F("unit_retail_price") - F("unit_member_price")),
                name="order_item_unit_profit_valid",
            ),

            models.CheckConstraint(
                condition=Q(unit_bv__gte=0),
                name="order_item_unit_bv_gte_zero",
            ),

            models.CheckConstraint(
                condition=Q(total_member_price=F("quantity") * F("unit_member_price")),
                name="order_item_total_member_valid",
            ),

            models.CheckConstraint(
                condition=Q(total_retail_price=F("quantity") * F("unit_retail_price")),
                name="order_item_total_retail_valid",
            ),

            models.CheckConstraint(
                condition=Q(total_profit=F("quantity") * F("unit_profit")),
                name="order_item_total_profit_valid",
            ),

            models.CheckConstraint(
                condition=Q(total_bv=F("quantity") * F("unit_bv")),
                name="order_item_total_bv_valid",
            ),
        ]

    def __str__(self):
        return f"{self.product_snapshot.get('name', 'Product')} - {self.quantity}"


#TODO :
"""
### OrderItem – Model Layer Rules

1. **Database Integrity**
   - Enforce `quantity > 0` using both field validation and database constraints.
   - Enforce uniqueness of `(order, product)` using a UniqueConstraint.
   - Use CheckConstraints for important financial relationships.
   - Prevent negative prices, profits, and BV values.

2. **Historical Data**
   - Store product information at order creation time.
   - Never rely on the current Product fields to reconstruct historical order information.
   - Keep financial snapshots in dedicated DecimalFields.
   - Use `product_snapshot` for descriptive product information such as name, SKU, and description.

3. **Relationships**
   - Use CASCADE for the Order relationship.
   - Use PROTECT for the Product relationship.
   - Use meaningful `related_name` values for reverse relationships.

4. **Financial Data**
   - Always use DecimalField instead of FloatField.
   - Calculate financial values using Decimal.
   - Keep unit values and total values consistent.
   - Never accept financial values directly from frontend input.

5. **Model Responsibilities**
   - Do not put order creation or financial calculation workflows inside model save() methods.
   - Keep business logic in the Service Layer.
   - Use database constraints to protect data integrity even when application-level validation is bypassed.
   - Do not add redundant database indexes when ForeignKey or UniqueConstraint already creates the required indexes.
"""