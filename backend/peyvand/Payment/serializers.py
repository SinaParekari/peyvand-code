from decimal import Decimal
from rest_framework import serializers

from Payment.models import PayoutRequest


class PayoutRequestCreateSerializer(serializers.Serializer):
    amount = serializers.DecimalField(
        max_digits=16,
        decimal_places=2,
        min_value=Decimal("0.01"),
    )

class PayoutRequestListSerializer(serializers.ModelSerializer):
    class Meta:
        model = PayoutRequest
        fields = [
            "id",
            "amount",
            "iban",
            "status",
            "payment_tracking_code",
            "rejection_reason",
            "failed_reason",
            "created_at",
            "updated_at",
            "reviewed_at",
            "paid_at",
            "failed_at",
        ]
        read_only_fields = fields

class PayoutRequestDetailSerializer(serializers.ModelSerializer):
    class Meta:
        model = PayoutRequest
        fields = [
            "id",
            "amount",
            "iban",
            "status",
            "payment_tracking_code",
            "rejection_reason",
            "failed_reason",
            "created_at",
            "updated_at",
            "reviewed_at",
            "paid_at",
            "failed_at",
        ]
        read_only_fields = fields