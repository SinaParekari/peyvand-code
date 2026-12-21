from datetime import date

from django.core.exceptions import ValidationError as DjangoValidationError
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import NotFound, ValidationError as DRFValidationError
from rest_framework.generics import GenericAPIView, ListAPIView, RetrieveAPIView
from rest_framework.response import Response

from django.db.models import Sum
from Commission.models import CommissionEntry, MemberMonthlySnapshot, MonthlyCommissionCycle
from Commission.permissions import IsCommissionAdmin
from Commission.serializers import (
    CommissionCancelSerializer,
    CommissionEntryDetailSerializer,
    CommissionEntryListSerializer,
    CommissionSummarySerializer,
    EligibleOrderVolumeSerializer,
    MemberMonthlySnapshotSerializer,
    MonthlyCommissionCycleSerializer,
    PerformanceSeriesPointSerializer,
    VolumeSummarySerializer,
)
from Commission.services import (
    _get_effective_max_depth,
    _period_datetime_bounds,
    calculate_member_total_commission,
    calculate_order_volume,
    calculate_period_volume,
    cancel_commission_entry,
    get_cycle_commission_summary,
    get_eligible_orders,
    get_member_commissions,
    get_member_overall_commission_summary,
    get_member_personal_volume,
    get_member_snapshots,
    get_member_team_volume,
    pay_commission_entry,
)
from CustomerContact.permissions import IsApprovedActiveMember
from Member.services import get_direct_members
from MLMConfig.models import MLMSystemConfig, RankTierConfig
from Order.models import Order
from Wallet.models import LedgerEntry
from decimal import Decimal


def _resolve_cycle_param(raw_cycle: str | None) -> MonthlyCommissionCycle | None:
    """Resolve `?cycle=` given either a numeric cycle PK or a YYYY-MM period string."""
    if not raw_cycle:
        return None

    value = raw_cycle.strip()
    if value.isdigit():
        cycle = MonthlyCommissionCycle.objects.filter(pk=int(value)).first()
    else:
        cycle = MonthlyCommissionCycle.objects.filter(period=value).first()

    if cycle is None:
        raise NotFound("Commission cycle not found.")

    return cycle


def _parse_iso_date(raw_value: str | None, param_name: str) -> date | None:
    if not raw_value:
        return None
    try:
        return date.fromisoformat(raw_value.strip())
    except ValueError:
        raise DRFValidationError(
            {param_name: f"Invalid date format for {param_name}. Use YYYY-MM-DD."}
        )


def _django_to_drf_validation_error(exc: DjangoValidationError) -> DRFValidationError:
    detail = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
    return DRFValidationError(detail)


def _build_wallet_tx_map(entries) -> dict[int, int]:
    entry_ids = [entry.pk for entry in entries]
    if not entry_ids:
        return {}

    return dict(
        LedgerEntry.objects
        .filter(
            source_type=LedgerEntry.SourceType.COMMISSION,
            entry_type=LedgerEntry.EntryType.CREDIT,
            source_id__in=entry_ids,
        )
        .values_list("source_id", "id")
    )


class MonthlyCommissionCycleListView(ListAPIView):
    """List monthly commission cycles (for filters and rank/commission views)."""

    serializer_class = MonthlyCommissionCycleSerializer
    permission_classes = [IsApprovedActiveMember]

    def get_queryset(self):
        queryset = MonthlyCommissionCycle.objects.all().order_by("-period")
        status_param = self.request.query_params.get("status")
        if status_param:
            status_value = status_param.strip().upper()
            if status_value not in MonthlyCommissionCycle.Status.values:
                raise DRFValidationError({"status": "Invalid commission cycle status."})
            queryset = queryset.filter(status=status_value)
        return queryset


class CommissionEntryListView(ListAPIView):
    """
    List the authenticated member's commission entries.
    Reuses `Commission.services.get_member_commissions`.

    Supported query params:
      - `cycle` (cycle ID or YYYY-MM period)
      - `commission_type` (UNILEVEL | MATCHING_BONUS | RANK_BONUS)
      - `status` (PENDING | APPROVED | PAID | CANCELLED)
      - `date_from` (YYYY-MM-DD)
      - `date_to` (YYYY-MM-DD)
      - `page` (PageNumberPagination)
    """

    serializer_class = CommissionEntryListSerializer
    permission_classes = [IsApprovedActiveMember]

    def get_queryset(self):
        member = self.request.user.member_profile
        params = self.request.query_params

        cycle = _resolve_cycle_param(params.get("cycle"))
        commission_type = params.get("commission_type")
        if commission_type:
            commission_type = commission_type.strip().upper()

        status_param = params.get("status")
        if status_param:
            status_param = status_param.strip().upper()
            if status_param not in CommissionEntry.Status.values:
                raise DRFValidationError({"status": "Invalid commission status."})

        date_from = _parse_iso_date(params.get("date_from"), "date_from")
        date_to = _parse_iso_date(params.get("date_to"), "date_to")

        try:
            queryset = get_member_commissions(
                member=member,
                cycle=cycle,
                commission_type=commission_type,
                date_from=date_from,
                date_to=date_to,
            )
        except DjangoValidationError as exc:
            raise _django_to_drf_validation_error(exc)

        if status_param:
            queryset = queryset.filter(status=status_param)

        return queryset.select_related(
            "cycle",
            "source_member__user",
            "source_order",
        )

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        items = page if page is not None else list(queryset)
        context = self.get_serializer_context()
        context["wallet_tx_map"] = _build_wallet_tx_map(items)
        serializer = self.get_serializer(items, many=True, context=context)

        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)


class CommissionEntryDetailView(RetrieveAPIView):
    """Retrieve a single commission entry owned by the authenticated member."""

    serializer_class = CommissionEntryDetailSerializer
    permission_classes = [IsApprovedActiveMember]

    def get_queryset(self):
        return (
            CommissionEntry.objects
            .filter(member=self.request.user.member_profile)
            .select_related(
                "cycle",
                "source_member__user",
                "source_order",
            )
        )


class CommissionSummaryView(GenericAPIView):
    """
    Return commission summary totals (by type & by status) for the authenticated member.
    Reuses `get_cycle_commission_summary` and `calculate_member_total_commission`
    when `?cycle=` is given, or `get_member_overall_commission_summary` otherwise.
    """

    serializer_class = CommissionSummarySerializer
    permission_classes = [IsApprovedActiveMember]

    @extend_schema(
        parameters=[
            OpenApiParameter(
                name="cycle",
                type=str,
                required=False,
                description="Filter by cycle ID or YYYY-MM period.",
            )
        ],
        responses=CommissionSummarySerializer,
    )
    def get(self, request):
        member = request.user.member_profile
        cycle = _resolve_cycle_param(request.query_params.get("cycle"))

        try:
            if cycle is not None:
                summary = get_cycle_commission_summary(
                    cycle=cycle,
                    member=member,
                )
                summary["payable_total"] = calculate_member_total_commission(
                    member=member,
                    cycle=cycle,
                )
            else:
                summary = get_member_overall_commission_summary(member=member)
        except DjangoValidationError as exc:
            raise _django_to_drf_validation_error(exc)

        return Response(
            CommissionSummarySerializer(summary).data,
            status=status.HTTP_200_OK,
        )


class MemberMonthlySnapshotListView(ListAPIView):
    """
    List historical monthly snapshots (PBV, group BV, frontline count, rank snapshot)
    for the authenticated member.
    """

    serializer_class = MemberMonthlySnapshotSerializer
    permission_classes = [IsApprovedActiveMember]

    def get_queryset(self):
        member = self.request.user.member_profile
        cycle = _resolve_cycle_param(self.request.query_params.get("cycle"))
        try:
            return get_member_snapshots(member=member, cycle=cycle)
        except DjangoValidationError as exc:
            raise _django_to_drf_validation_error(exc)


class MemberMonthlySnapshotDetailView(RetrieveAPIView):
    """Retrieve a single monthly snapshot owned by the authenticated member."""

    serializer_class = MemberMonthlySnapshotSerializer
    permission_classes = [IsApprovedActiveMember]

    def get_queryset(self):
        return get_member_snapshots(member=self.request.user.member_profile)


# --- Admin-only operational endpoints ---

class CommissionPayView(GenericAPIView):
    """
    Admin-only endpoint to settle an APPROVED commission entry into the
    member's Wallet using `Wallet.services.credit_wallet`.
    """

    serializer_class = CommissionEntryDetailSerializer
    permission_classes = [IsCommissionAdmin]

    @extend_schema(request=None, responses=CommissionEntryDetailSerializer)
    def post(self, request, pk):
        commission = (
            CommissionEntry.objects
            .select_related("member", "cycle", "source_member__user", "source_order")
            .filter(pk=pk)
            .first()
        )
        if commission is None:
            return Response(
                {"detail": "Commission entry not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            commission, ledger_entry = pay_commission_entry(
                commission=commission,
                actor=request.user,
            )
        except DjangoValidationError as exc:
            raise _django_to_drf_validation_error(exc)

        context = {
            "request": request,
            "wallet_tx_map": (
                {commission.pk: ledger_entry.pk} if ledger_entry else {}
            ),
        }
        return Response(
            {
                "message": "Commission paid to member wallet successfully.",
                "commission": CommissionEntryDetailSerializer(
                    commission, context=context
                ).data,
                "wallet_transaction_id": ledger_entry.pk if ledger_entry else None,
            },
            status=status.HTTP_200_OK,
        )


class CommissionCancelView(GenericAPIView):
    """
    Admin-only endpoint to cancel a PENDING or APPROVED commission entry
    using `Commission.services.cancel_commission_entry`.
    """

    serializer_class = CommissionCancelSerializer
    permission_classes = [IsCommissionAdmin]

    def post(self, request, pk):
        commission = (
            CommissionEntry.objects
            .select_related("member", "cycle", "source_member__user", "source_order")
            .filter(pk=pk)
            .first()
        )
        if commission is None:
            return Response(
                {"detail": "Commission entry not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            commission = cancel_commission_entry(
                commission=commission,
                reason=serializer.validated_data["reason"],
                actor=request.user,
            )
        except DjangoValidationError as exc:
            raise _django_to_drf_validation_error(exc)

        return Response(
            CommissionEntryDetailSerializer(
                commission, context={"request": request}
            ).data,
            status=status.HTTP_200_OK,
        )


# --- VolumeEngine endpoints ---

def _serialize_rank_tier(rank: RankTierConfig | None) -> dict | None:
    if rank is None:
        return None
    return {
        "id": rank.pk,
        "name": rank.name,
        "tier_order": rank.tier_order,
        "required_pbv": rank.required_pbv,
        "required_group_bv": rank.required_group_bv,
        "required_qualified_frontline": rank.required_qualified_frontline,
    }


def _resolve_next_rank(current_rank: RankTierConfig | None) -> RankTierConfig | None:
    active_ranks = RankTierConfig.objects.filter(is_active=True).order_by("tier_order")
    if current_rank is None:
        return active_ranks.first()
    return active_ranks.filter(tier_order__gt=current_rank.tier_order).first()


def _parse_optional_depth(raw_depth: str | None) -> int | None:
    if raw_depth is None or raw_depth.strip() == "":
        return None
    try:
        depth = int(raw_depth.strip())
    except ValueError:
        raise DRFValidationError({"max_depth": "max_depth must be a non-negative integer."})
    if depth < 0:
        raise DRFValidationError({"max_depth": "max_depth cannot be negative."})
    return depth


class VolumeSummaryView(GenericAPIView):
    """
    Return live PBV, team BV, group BV (depths 1-3), total BV, active frontline count,
    and rank progression data for the authenticated member.
    """

    serializer_class = VolumeSummarySerializer
    permission_classes = [IsApprovedActiveMember]

    @extend_schema(
        summary="Get live VolumeEngine summary and rank progression for current member",
        parameters=[
            OpenApiParameter(
                name="cycle",
                type=str,
                required=False,
                description="Cycle ID or YYYY-MM period. Defaults to latest cycle.",
            ),
            OpenApiParameter(
                name="max_depth",
                type=int,
                required=False,
                description="Optional team volume max depth.",
            ),
        ],
        responses={200: VolumeSummarySerializer},
    )
    def get(self, request):
        member = request.user.member_profile
        raw_cycle = request.query_params.get("cycle")
        max_depth = _parse_optional_depth(request.query_params.get("max_depth"))

        if raw_cycle:
            cycle = _resolve_cycle_param(raw_cycle)
        else:
            cycle = MonthlyCommissionCycle.objects.order_by("-period").first()

        active_config = MLMSystemConfig.objects.filter(is_active=True).first()
        current_rank = member.current_rank
        next_rank = _resolve_next_rank(current_rank)

        try:
            effective_max_depth = _get_effective_max_depth(max_depth)
            active_direct_count = get_direct_members(member, active_only=True).count()

            if cycle is None:
                personal_bv = Decimal("0.00")
                team_bv = Decimal("0.00")
                group_bv_depth_3 = Decimal("0.00")
                total_bv = Decimal("0.00")
                eligible_orders_count = 0
            else:
                personal_bv = get_member_personal_volume(member=member, cycle=cycle)
                team_bv = get_member_team_volume(
                    member=member,
                    cycle=cycle,
                    max_depth=max_depth,
                    include_personal=False,
                )
                group_bv_depth_3 = get_member_team_volume(
                    member=member,
                    cycle=cycle,
                    max_depth=3,
                    include_personal=False,
                )
                if max_depth is None:
                    total_bv = calculate_period_volume(
                        member=member,
                        cycle=cycle,
                        include_team=True,
                    )
                else:
                    total_bv = (personal_bv + team_bv).quantize(Decimal("0.01"))
                eligible_orders_count = get_eligible_orders(
                    member=member,
                    cycle=cycle,
                ).count()
        except DjangoValidationError as exc:
            raise _django_to_drf_validation_error(exc)

        payload = {
            "cycle_id": cycle.pk if cycle else None,
            "period": cycle.period if cycle else None,
            "cycle_status": cycle.status if cycle else None,
            "max_depth": effective_max_depth,
            "personal_bv": personal_bv,
            "team_bv": team_bv,
            "group_bv_depth_3": group_bv_depth_3,
            "total_bv": total_bv,
            "eligible_orders_count": eligible_orders_count,
            "active_direct_count": active_direct_count,
            "min_monthly_pbv": active_config.min_monthly_pbv if active_config else None,
            "current_rank": _serialize_rank_tier(current_rank),
            "next_rank": _serialize_rank_tier(next_rank),
        }

        return Response(
            VolumeSummarySerializer(payload).data,
            status=status.HTTP_200_OK,
        )


class EligibleOrdersVolumeView(GenericAPIView):
    """
    List orders eligible for BV calculation in a cycle for the authenticated member.
    Reuses `Commission.services.get_eligible_orders` and `calculate_order_volume`.
    """

    serializer_class = EligibleOrderVolumeSerializer
    permission_classes = [IsApprovedActiveMember]

    @extend_schema(
        summary="List eligible orders and verified BV for a cycle",
        parameters=[
            OpenApiParameter(
                name="cycle",
                type=str,
                required=False,
                description="Cycle ID or YYYY-MM period. Defaults to latest cycle.",
            ),
            OpenApiParameter(
                name="statuses",
                type=str,
                required=False,
                description="Comma-separated Order statuses (e.g. SHIPPED,DELIVERED).",
            ),
        ],
        responses={200: EligibleOrderVolumeSerializer(many=True)},
    )
    def get(self, request):
        member = request.user.member_profile
        raw_cycle = request.query_params.get("cycle")
        raw_statuses = request.query_params.get("statuses")

        if raw_cycle:
            cycle = _resolve_cycle_param(raw_cycle)
        else:
            cycle = MonthlyCommissionCycle.objects.order_by("-period").first()

        if cycle is None:
            return Response([], status=status.HTTP_200_OK)

        statuses = None
        if raw_statuses and raw_statuses.strip():
            statuses = [
                part.strip().upper()
                for part in raw_statuses.split(",")
                if part.strip()
            ]

        try:
            orders = list(
                get_eligible_orders(
                    member=member,
                    cycle=cycle,
                    statuses=statuses,
                ).select_related("commission_cycle")
            )
            payload = [
                {
                    "id": order.pk,
                    "order_number": order.order_number,
                    "status": order.status,
                    "commission_cycle": order.commission_cycle_id,
                    "cycle_period": order.commission_cycle.period if order.commission_cycle_id else None,
                    "calculated_bv": calculate_order_volume(order),
                    "stored_total_bv": order.total_bv,
                    "created_at": order.created_at,
                    "shipped_at": order.shipped_at,
                    "delivered_at": order.delivered_at,
                }
                for order in orders
            ]
        except DjangoValidationError as exc:
            raise _django_to_drf_validation_error(exc)

        return Response(
            EligibleOrderVolumeSerializer(payload, many=True).data,
            status=status.HTTP_200_OK,
        )


class OrderVolumeDetailView(GenericAPIView):
    """
    Calculate and return verified BV for a single order owned by the current member.
    Reuses `Commission.services.calculate_order_volume`.
    """

    serializer_class = EligibleOrderVolumeSerializer
    permission_classes = [IsApprovedActiveMember]

    @extend_schema(
        summary="Get verified BV for a single order owned by the current member",
        responses={200: EligibleOrderVolumeSerializer},
    )
    def get(self, request, order_id):
        order = (
            Order.objects
            .select_related("commission_cycle")
            .filter(
                pk=order_id,
                member=request.user.member_profile,
            )
            .first()
        )
        if order is None:
            return Response(
                {"detail": "Order not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            calculated_bv = calculate_order_volume(order)
        except DjangoValidationError as exc:
            raise _django_to_drf_validation_error(exc)

        payload = {
            "id": order.pk,
            "order_number": order.order_number,
            "status": order.status,
            "commission_cycle": order.commission_cycle_id,
            "cycle_period": order.commission_cycle.period if order.commission_cycle_id else None,
            "calculated_bv": calculated_bv,
            "stored_total_bv": order.total_bv,
            "created_at": order.created_at,
            "shipped_at": order.shipped_at,
            "delivered_at": order.delivered_at,
        }

        return Response(
            EligibleOrderVolumeSerializer(payload).data,
            status=status.HTTP_200_OK,
        )


class PerformanceSeriesView(GenericAPIView):
    """
    Return the last N monthly cycles' PBV, total commission (non-cancelled),
    and credited retail profit for the authenticated member's dashboard chart.
    """

    serializer_class = PerformanceSeriesPointSerializer
    permission_classes = [IsApprovedActiveMember]

    @extend_schema(
        summary="Get monthly PBV, commission, and retail profit performance series",
        parameters=[
            OpenApiParameter(
                name="months",
                type=int,
                required=False,
                description="Number of recent cycles to return (1..12, default 6).",
            ),
        ],
        responses={200: PerformanceSeriesPointSerializer(many=True)},
    )
    def get(self, request):
        raw_months = request.query_params.get("months")
        months = 6
        if raw_months is not None and raw_months.strip() != "":
            try:
                months = int(raw_months.strip())
            except ValueError:
                raise DRFValidationError({"months": "months must be an integer."})
            if not 1 <= months <= 12:
                raise DRFValidationError({"months": "months must be between 1 and 12."})

        member = request.user.member_profile
        cycles = list(MonthlyCommissionCycle.objects.order_by("-period")[:months])
        cycles.reverse()

        if not cycles:
            return Response([], status=status.HTTP_200_OK)

        cycle_ids = [c.pk for c in cycles]
        snapshots_by_cycle = dict(
            MemberMonthlySnapshot.objects
            .filter(member=member, cycle_id__in=cycle_ids)
            .values_list("cycle_id", "personal_bv")
        )
        commissions_by_cycle = dict(
            CommissionEntry.objects
            .filter(member=member, cycle_id__in=cycle_ids)
            .exclude(status=CommissionEntry.Status.CANCELLED)
            .values("cycle_id")
            .annotate(total=Sum("amount"))
            .values_list("cycle_id", "total")
        )

        series = []
        for cycle in cycles:
            if cycle.pk in snapshots_by_cycle:
                pbv = snapshots_by_cycle[cycle.pk]
            else:
                pbv = get_member_personal_volume(member=member, cycle=cycle)

            commission_total = commissions_by_cycle.get(cycle.pk) or Decimal("0.00")

            start_dt, end_dt = _period_datetime_bounds(cycle.period)
            retail_profit = (
                LedgerEntry.objects
                .filter(
                    wallet__member=member,
                    entry_type=LedgerEntry.EntryType.CREDIT,
                    source_type=LedgerEntry.SourceType.RETAIL_PROFIT,
                    created_at__range=(start_dt, end_dt),
                )
                .aggregate(total=Sum("amount"))["total"]
                or Decimal("0.00")
            )

            series.append({
                "cycle_id": cycle.pk,
                "period": cycle.period,
                "pbv": pbv,
                "commission": commission_total,
                "retail_profit": retail_profit,
            })

        return Response(
            PerformanceSeriesPointSerializer(series, many=True).data,
            status=status.HTTP_200_OK,
        )
