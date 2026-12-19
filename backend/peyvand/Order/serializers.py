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
