
from decimal import Decimal

from rest_framework import serializers

from .models import Wallet, LedgerEntry, WalletTopUp

from Payment.models import Payment

class WalletSerializer(serializers.ModelSerializer):
    available_balance = serializers.SerializerMethodField()

    class Meta:
        model = Wallet
        fields = [
            "balance",
            "reserved_balance",
            "available_balance",
            "is_active",
        ]

    def get_available_balance(self, obj: Wallet) -> Decimal:
        return obj.balance - obj.reserved_balance

class LedgerEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = LedgerEntry
        fields = [
            "id",
            "entry_type",
            "amount",
            "balance_after",
            "source_type",
            "source_id",
            "description",
            "created_at",
        ]
        read_only_fields = fields

class WalletTopUpCreateSerializer(serializers.Serializer):
    amount = serializers.DecimalField(
        max_digits=16,
        decimal_places=2,
        min_value=Decimal("0.01"),
    )

class WalletTopUpListSerializer(serializers.ModelSerializer):
    class Meta:
        model = WalletTopUp
        fields = [
            "id",
            "reference_code",
            "amount",
            "status",
            "created_at",
            "paid_at",
        ]
        read_only_fields = fields

class TopUpPaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = [
            "id",
            "payment_method",
            "payer_type",
            "amount",
            "status",
            "provider",
            "paid_at",
            "failure_reason_code",
            "failure_reason_message",
            "created_at",
        ]
        read_only_fields = fields


class WalletTopUpDetailSerializer(serializers.ModelSerializer):
    payments = TopUpPaymentSerializer(many=True, read_only=True)

    class Meta:
        model = WalletTopUp
        fields = [
            "id",
            "reference_code",
            "amount",
            "status",
            "created_at",
            "paid_at",
            "payments",
        ]
        read_only_fields = fields


class WalletSummarySerializer(serializers.Serializer):
    balance = serializers.DecimalField(max_digits=16, decimal_places=2)
    reserved_balance = serializers.DecimalField(max_digits=16, decimal_places=2)
    available_balance = serializers.DecimalField(max_digits=16, decimal_places=2)
    is_active = serializers.BooleanField()
    total_commission_credited = serializers.DecimalField(max_digits=16, decimal_places=2)
    total_retail_profit_credited = serializers.DecimalField(max_digits=16, decimal_places=2)
    pending_payouts_count = serializers.IntegerField()
    pending_payouts_total = serializers.DecimalField(max_digits=16, decimal_places=2)
