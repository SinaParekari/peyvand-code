from rest_framework import serializers

from CustomerContact.models import CustomerContact
from Order.models import Order, OrderItem
from Product.models import Product


class OrderListSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = [
            "id",
            "order_number",
            "customer",
            "recipient_name",
            "status",
            "payment_method",
            "total_member_price",
            "total_retail_price",
            "total_profit",
            "total_bv",
            "created_at",
        ]
        read_only_fields = fields

class OrderItemDetailSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = [
            "id",
            "product",
            "quantity",
            "unit_member_price",
            "unit_retail_price",
            "unit_profit",
            "unit_bv",
            "total_member_price",
            "total_retail_price",
            "total_profit",
            "total_bv",
            "product_snapshot",
        ]
        read_only_fields = fields


class OrderDetailSerializer(serializers.ModelSerializer):
    items = OrderItemDetailSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = [
            "id",
            "order_number",
            "customer",
            "status",
            "payment_method",
            "profit_settlement_method",
            "public_payment_token",
            "tracking_code",
            "recipient_name",
            "recipient_phone",
            "shipping_address",
            "shipping_postal_code",
            "total_member_price",
            "total_retail_price",
            "total_profit",
            "total_bv",
            "paid_at",
            "shipped_at",
            "delivered_at",
            "cancelled_at",
            "created_at",
            "updated_at",
            "items",
        ]
        read_only_fields = fields

class OrderItemCreateSerializer(serializers.Serializer):
    product = serializers.PrimaryKeyRelatedField(
        queryset=Product.objects.all()
    )
    quantity = serializers.IntegerField(min_value=1)


class OrderCreateSerializer(serializers.Serializer):
    customer = serializers.PrimaryKeyRelatedField(
        queryset=CustomerContact.objects.all()
    )
    payment_method = serializers.ChoiceField(
        choices=Order.PaymentMethod.choices
    )
    items = OrderItemCreateSerializer(
        many=True,
        allow_empty=False
    )

class OrderCancelSerializer(serializers.Serializer):
    reason = serializers.CharField(
        max_length=500,
        allow_blank=False,
        trim_whitespace=True,
    )


class PublicOrderItemSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    sku = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = [
            "id",
            "name",
            "sku",
            "quantity",
            "unit_retail_price",
            "total_retail_price",
        ]
        read_only_fields = fields

    def get_name(self, obj: OrderItem) -> str:
        snapshot = obj.product_snapshot if isinstance(obj.product_snapshot, dict) else {}
        return str(snapshot.get("name") or "")

    def get_sku(self, obj: OrderItem) -> str:
        snapshot = obj.product_snapshot if isinstance(obj.product_snapshot, dict) else {}
        return str(snapshot.get("sku") or "")


class PublicOrderSerializer(serializers.ModelSerializer):
    items = PublicOrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = [
            "order_number",
            "status",
            "recipient_name",
            "recipient_phone",
            "shipping_address",
            "shipping_postal_code",
            "total_retail_price",
            "tracking_code",
            "created_at",
            "paid_at",
            "items",
        ]
        read_only_fields = fields


class PublicOrderPayResponseSerializer(serializers.Serializer):
    payment_url = serializers.URLField()
    track_id = serializers.CharField()
    order_number = serializers.CharField()
    amount = serializers.DecimalField(max_digits=14, decimal_places=2)


class PublicOrderCallbackResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    message = serializers.CharField()
    order_number = serializers.CharField(required=False, allow_blank=True)
    track_id = serializers.CharField(required=False, allow_blank=True)
    amount = serializers.CharField(required=False, allow_blank=True)


class OrderSummarySerializer(serializers.Serializer):
    total = serializers.IntegerField()
    pending = serializers.IntegerField()
    paid = serializers.IntegerField()
    processing = serializers.IntegerField()
    shipped = serializers.IntegerField()
    delivered = serializers.IntegerField()
    cancelled = serializers.IntegerField()
    failed = serializers.IntegerField()
