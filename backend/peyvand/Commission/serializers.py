from rest_framework import serializers

from Commission.models import (
    CommissionEntry,
    MemberMonthlySnapshot,
    MonthlyCommissionCycle,
)
from Wallet.models import LedgerEntry


class MonthlyCommissionCycleSerializer(serializers.ModelSerializer):
    class Meta:
        model = MonthlyCommissionCycle
        fields = [
            "id",
            "period",
            "status",
            "started_at",
            "completed_at",
        ]
        read_only_fields = fields


class MemberMonthlySnapshotSerializer(serializers.ModelSerializer):
    cycle_period = serializers.CharField(
        source="cycle.period",
        read_only=True,
    )
    cycle_status = serializers.CharField(
        source="cycle.status",
        read_only=True,
    )
    sponsor_referral_code = serializers.SerializerMethodField()

    class Meta:
        model = MemberMonthlySnapshot
        fields = [
            "id",
            "cycle",
            "cycle_period",
            "cycle_status",
            "sponsor_snapshot",
            "sponsor_referral_code",
            "personal_bv",
            "group_bv",
            "qualified_frontline_count",
            "rank_snapshot",
            "qualified",
            "unqualified_reason",
            "created_at",
        ]
        read_only_fields = fields

    def get_sponsor_referral_code(self, obj: MemberMonthlySnapshot) -> str | None:
        if obj.sponsor_snapshot_id and obj.sponsor_snapshot:
            return obj.sponsor_snapshot.referral_code
        return None


class _WalletTransactionLookupMixin:
    def get_wallet_transaction_id(self, obj: CommissionEntry) -> int | None:
        tx_map = self.context.get("wallet_tx_map")
        if tx_map is not None:
            return tx_map.get(obj.pk)

        return (
            LedgerEntry.objects
            .filter(
                source_type=LedgerEntry.SourceType.COMMISSION,
                source_id=obj.pk,
                entry_type=LedgerEntry.EntryType.CREDIT,
            )
            .values_list("id", flat=True)
            .first()
        )

    def get_source_member_name(self, obj: CommissionEntry) -> str | None:
        if obj.source_member_id and obj.source_member and obj.source_member.user_id:
            user = obj.source_member.user
            full = f"{user.first_name} {user.last_name}".strip()
            return full or str(user.phone_number)
        return None


class CommissionEntryListSerializer(_WalletTransactionLookupMixin, serializers.ModelSerializer):
    cycle_period = serializers.CharField(
        source="cycle.period",
        read_only=True,
    )
    cycle_status = serializers.CharField(
        source="cycle.status",
        read_only=True,
    )
    source_member_name = serializers.SerializerMethodField()
    source_order_number = serializers.CharField(
        source="source_order.order_number",
        read_only=True,
        default=None,
    )
    wallet_transaction_id = serializers.SerializerMethodField()

    class Meta:
        model = CommissionEntry
        fields = [
            "id",
            "cycle",
            "cycle_period",
            "cycle_status",
            "commission_type",
            "amount",
            "calculation_base",
            "rate",
            "level",
            "source_member",
            "source_member_name",
            "source_order",
            "source_order_number",
            "rank_snapshot",
            "status",
            "wallet_transaction_id",
            "created_at",
        ]
        read_only_fields = fields


class CommissionEntryDetailSerializer(CommissionEntryListSerializer):
    class Meta(CommissionEntryListSerializer.Meta):
        fields = [
            *CommissionEntryListSerializer.Meta.fields,
            "calculation_details",
        ]
        read_only_fields = fields


class CommissionSummarySerializer(serializers.Serializer):
    cycle_id = serializers.IntegerField(allow_null=True)
    period = serializers.CharField(allow_null=True)
    member_id = serializers.IntegerField(allow_null=True)
    total_amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    total_entries = serializers.IntegerField()
    payable_total = serializers.DecimalField(max_digits=16, decimal_places=2)
    by_type = serializers.DictField(
        child=serializers.DecimalField(max_digits=16, decimal_places=2)
    )
    by_status = serializers.DictField(
        child=serializers.DecimalField(max_digits=16, decimal_places=2)
    )


class CommissionCancelSerializer(serializers.Serializer):
    reason = serializers.CharField(
        max_length=500,
        allow_blank=False,
        trim_whitespace=True,
    )


#region VolumeEngine Serializers
class RankTierSummarySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    tier_order = serializers.IntegerField()
    required_pbv = serializers.DecimalField(max_digits=12, decimal_places=2)
    required_group_bv = serializers.DecimalField(max_digits=12, decimal_places=2)
    required_qualified_frontline = serializers.IntegerField()


class VolumeSummarySerializer(serializers.Serializer):
    cycle_id = serializers.IntegerField(allow_null=True)
    period = serializers.CharField(allow_null=True)
    cycle_status = serializers.CharField(allow_null=True)
    max_depth = serializers.IntegerField()
    personal_bv = serializers.DecimalField(max_digits=16, decimal_places=2)
    team_bv = serializers.DecimalField(max_digits=16, decimal_places=2)
    group_bv_depth_3 = serializers.DecimalField(max_digits=16, decimal_places=2)
    total_bv = serializers.DecimalField(max_digits=16, decimal_places=2)
    eligible_orders_count = serializers.IntegerField()
    active_direct_count = serializers.IntegerField()
    min_monthly_pbv = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        allow_null=True,
    )
    current_rank = RankTierSummarySerializer(allow_null=True)
    next_rank = RankTierSummarySerializer(allow_null=True)


class EligibleOrderVolumeSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    order_number = serializers.CharField()
    status = serializers.CharField()
    commission_cycle = serializers.IntegerField(allow_null=True)
    cycle_period = serializers.CharField(allow_null=True)
    calculated_bv = serializers.DecimalField(max_digits=16, decimal_places=2)
    stored_total_bv = serializers.DecimalField(max_digits=16, decimal_places=2)
    created_at = serializers.DateTimeField()
    shipped_at = serializers.DateTimeField(allow_null=True)
    delivered_at = serializers.DateTimeField(allow_null=True)


class PerformanceSeriesPointSerializer(serializers.Serializer):
    cycle_id = serializers.IntegerField()
    period = serializers.CharField()
    pbv = serializers.DecimalField(max_digits=16, decimal_places=2)
    commission = serializers.DecimalField(max_digits=16, decimal_places=2)
    retail_profit = serializers.DecimalField(max_digits=16, decimal_places=2)
#endregion
