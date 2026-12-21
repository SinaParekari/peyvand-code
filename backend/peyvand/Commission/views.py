from datetime import date

from django.core.exceptions import ValidationError as DjangoValidationError
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import NotFound, ValidationError as DRFValidationError
from rest_framework.generics import GenericAPIView, ListAPIView, RetrieveAPIView
from rest_framework.response import Response

from Commission.models import CommissionEntry, MonthlyCommissionCycle
from Commission.permissions import IsCommissionAdmin
from Commission.serializers import (
    CommissionCancelSerializer,
    CommissionEntryDetailSerializer,
    CommissionEntryListSerializer,
    CommissionSummarySerializer,
    MemberMonthlySnapshotSerializer,
    MonthlyCommissionCycleSerializer,
)
from Commission.services import (
    calculate_member_total_commission,
    cancel_commission_entry,
    get_cycle_commission_summary,
    get_member_commissions,
    get_member_overall_commission_summary,
    get_member_snapshots,
    pay_commission_entry,
)
from CustomerContact.permissions import IsApprovedActiveMember
from Wallet.models import LedgerEntry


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
