from rest_framework import serializers

from Order.models import Order
from .models import CustomerContact

class CustomerContactCreateSerializer(serializers.ModelSerializer):

    class Meta:
        model = CustomerContact
        fields = [
            "id",
            "full_name",
            "phone_number",
            "address",
            "city",
            "postal_code",
            "email",
            "note",
        ]
        read_only_fields = ["id"]

class CustomerContactListSerializer(serializers.ModelSerializer):

    orders_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = CustomerContact

        fields = [
            "id",
            "full_name",
            "phone_number",
            "created_at",
            "city",
            "orders_count",
        ]

        read_only_fields = fields

class CustomerDetailSerializer(serializers.ModelSerializer):
    total_orders = serializers.IntegerField(read_only=True)
    total_purchase_value = serializers.ReadOnlyField()

    class Meta:
        model = CustomerContact
        fields = [
            "id",
            "full_name",
            "phone_number",
            "city",
            "email",
            "note",
            "address",
            "postal_code",
            "created_at",
            "total_orders",
            "total_purchase_value",
        ]
        read_only_fields = fields

class CustomerOrderListSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = [
            "id",
            "order_number",
            "created_at",
            "total_retail_price",
            "payment_method",
            "status",
        ]
        read_only_fields = fields

class CustomerContactUpdateSerializer(serializers.ModelSerializer):

    class Meta:
        model = CustomerContact
        fields = [
            "full_name",
            "phone_number",
            "address",
            "city",
            "postal_code",
            "email",
            "note",
        ]