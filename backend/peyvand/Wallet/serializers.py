
from decimal import Decimal

from rest_framework import serializers

from .models import Wallet, LedgerEntry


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
