from decimal import Decimal
from urllib.parse import urlencode
from django.db.models import Count, Sum
from django.http import HttpResponseRedirect
from drf_spectacular.utils import extend_schema
from rest_framework.generics import GenericAPIView, ListAPIView, RetrieveAPIView
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from Payment.models import PayoutRequest
from .models import LedgerEntry, WalletTopUp
from .serializers import (
    LedgerEntrySerializer,
    WalletSerializer,
    WalletSummarySerializer,
    WalletTopUpDetailSerializer,
    WalletTopUpListSerializer,
)
from .services import get_member_wallet, fail_topup, fail_topup_immediately
from CustomerContact.permissions import IsApprovedActiveMember

from rest_framework.permissions import AllowAny
from rest_framework.throttling import UserRateThrottle
from peyvand.throttles import PostScopedRateThrottle
from rest_framework.exceptions import ValidationError

from Payment.services import (
    handle_payment_callback,
    confirm_payment,
)

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError

from rest_framework.exceptions import ValidationError as DRFValidationError

from .serializers import WalletTopUpCreateSerializer
from .services import create_topup_request

from Payment.services import (
    initiate_wallet_topup_payment,
    PaymentInitiationError,
    mark_payment_failed,
)

class MyWalletView(APIView):
    permission_classes = [IsApprovedActiveMember]

    def get(self, request):
        wallet = get_member_wallet(
            member=request.user.member_profile,
            create_if_missing=False,
        )

        if wallet is None:
            return Response(
                {"detail": "Wallet not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = WalletSerializer(wallet)

        return Response(serializer.data)


class WalletSummaryView(GenericAPIView):
    serializer_class = WalletSummarySerializer
    permission_classes = [IsApprovedActiveMember]

    @extend_schema(
        summary="Get aggregated wallet balance, credited totals, and pending payouts",
        responses={200: WalletSummarySerializer},
    )
    def get(self, request):
        member = request.user.member_profile
        wallet = get_member_wallet(member=member, create_if_missing=False)

        if wallet is None:
            balance = Decimal("0.00")
            reserved_balance = Decimal("0.00")
            available_balance = Decimal("0.00")
            is_active = False
            total_commission_credited = Decimal("0.00")
            total_retail_profit_credited = Decimal("0.00")
        else:
            balance = wallet.balance
            reserved_balance = wallet.reserved_balance
            available_balance = wallet.balance - wallet.reserved_balance
            is_active = wallet.is_active

            credits_qs = LedgerEntry.objects.filter(
                wallet=wallet,
                entry_type=LedgerEntry.EntryType.CREDIT,
            )
            total_commission_credited = (
                credits_qs.filter(source_type=LedgerEntry.SourceType.COMMISSION)
                .aggregate(total=Sum("amount"))["total"]
                or Decimal("0.00")
            )
            total_retail_profit_credited = (
                credits_qs.filter(source_type=LedgerEntry.SourceType.RETAIL_PROFIT)
                .aggregate(total=Sum("amount"))["total"]
                or Decimal("0.00")
            )

        payout_agg = PayoutRequest.objects.filter(
            member=member,
            status__in=[
                PayoutRequest.Status.PENDING,
                PayoutRequest.Status.APPROVED,
            ],
        ).aggregate(
            total_count=Count("id"),
            total_amount=Sum("amount"),
        )

        payload = {
            "balance": balance,
            "reserved_balance": reserved_balance,
            "available_balance": available_balance,
            "is_active": is_active,
            "total_commission_credited": total_commission_credited,
            "total_retail_profit_credited": total_retail_profit_credited,
            "pending_payouts_count": payout_agg["total_count"] or 0,
            "pending_payouts_total": payout_agg["total_amount"] or Decimal("0.00"),
        }

        return Response(
            WalletSummarySerializer(payload).data,
            status=status.HTTP_200_OK,
        )


class WalletTransactionsView(ListAPIView):
    serializer_class = LedgerEntrySerializer
    permission_classes = [IsApprovedActiveMember]

    def get_queryset(self):
        return (
            LedgerEntry.objects
            .filter(wallet__member__user=self.request.user)
            .select_related("wallet")
            .order_by("-created_at")
        )

class ZibalCallbackView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = []

    def _build_frontend_redirect(
        self,
        *,
        success: bool,
        message: str,
        track_id: str = "",
        status_code: str = "",
        topup_id: str = "",
        amount: str = "",
    ):
        params = {
            "verified": "1",
            "success": "1" if success else "0",
            "message": message,
        }
        if track_id:
            params["trackId"] = str(track_id)
        if status_code:
            params["status"] = str(status_code)
        if topup_id:
            params["orderId"] = str(topup_id)
        if amount:
            params["amount"] = str(amount)

        base_url = settings.FRONTEND_URL.rstrip("/")
        return HttpResponseRedirect(
            f"{base_url}/wallet/payments/zibal/callback?{urlencode(params)}"
        )

    def get(self, request):
        query_dict = request.query_params.dict()
        track_id = query_dict.get("trackId", "")
        zibal_status = query_dict.get("status", "")
        order_id = query_dict.get("orderId", "")
        wants_json = query_dict.get("format") == "json"

        try:
            result = handle_payment_callback(
                gateway_name="ZIBAL",
                payload=query_dict,
            )

            payment = result.get("payment")
            if result["success"] and not result.get("already_processed"):
                confirm_payment(
                    payment=payment,
                    verification_result=result["verification_result"],
                    actor=None,
                )

            success = bool(result["success"])
            message = (
                "Payment successfully completed."
                if success
                else result.get("message", "Payment was not successful.")
            )
            topup_id = (
                str(payment.wallet_top_up_id)
                if payment and payment.wallet_top_up_id
                else order_id
            )
            amount = str(payment.amount) if payment else ""

            if wants_json:
                return Response(
                    {"success": success, "message": message},
                    status=status.HTTP_200_OK,
                )

            return self._build_frontend_redirect(
                success=success,
                message=message,
                track_id=track_id,
                status_code=zibal_status,
                topup_id=topup_id,
                amount=amount,
            )

        except (ValidationError, DjangoValidationError) as exc:
            error_message = (
                " ".join(str(m) for m in exc.messages)
                if isinstance(exc, DjangoValidationError)
                else str(exc.detail)
            )
            if wants_json:
                return Response(
                    {"detail": error_message},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return self._build_frontend_redirect(
                success=False,
                message=error_message,
                track_id=track_id,
                status_code=zibal_status,
                topup_id=order_id,
            )

        except Exception:
            error_message = "Payment verification could not be completed."
            if wants_json:
                return Response(
                    {"success": False, "message": error_message},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )
            return self._build_frontend_redirect(
                success=False,
                message=error_message,
                track_id=track_id,
                status_code=zibal_status,
                topup_id=order_id,
            )


class WalletTopUpListCreateView(ListAPIView):
    permission_classes = [IsApprovedActiveMember]
    serializer_class = WalletTopUpListSerializer
    throttle_classes = [UserRateThrottle, PostScopedRateThrottle]
    throttle_scope = "topup_create"

    def get_queryset(self):
        return (
            WalletTopUp.objects
            .filter(wallet__member__user=self.request.user)
            .order_by("-created_at")
        )

    def post(self, request):
        serializer = WalletTopUpCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            wallet_topup = create_topup_request(
                member=request.user,
                amount=serializer.validated_data["amount"],
            )

            result = initiate_wallet_topup_payment(
                wallet_top_up=wallet_topup,
                gateway="ZIBAL",
                payer=request.user,
                return_url=settings.ZIBAL_CALLBACK_URL,
            )

            return Response(
                {
                    "message": "Redirect to payment gateway.",
                    "topup_id": wallet_topup.pk,
                    "reference_code": str(wallet_topup.reference_code),
                    "amount": str(wallet_topup.amount),
                    "payment_url": result["payment_url"],
                },
                status=status.HTTP_201_CREATED,
            )

        except PaymentInitiationError as exc:
            if not exc.uncertain:
                mark_payment_failed(
                    payment=exc.payment,
                    reason_code="GATEWAY_REQUEST_FAILED",
                    reason_message="Payment gateway rejected the request.",
                    actor=request.user,
                )

                fail_topup_immediately(wallet_topup)

            return Response(
                {
                    "success": False,
                    "message": (
                        "Payment status is being checked."
                        if exc.uncertain
                        else "Could not initiate payment."
                    ),
                    "topup_id": wallet_topup.pk,
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        except DjangoValidationError as exc:
            return Response(
                {"detail": exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )

class WalletTopUpDetailView(RetrieveAPIView):
    serializer_class = WalletTopUpDetailSerializer
    permission_classes = [IsApprovedActiveMember]

    def get_queryset(self):
        return (
            WalletTopUp.objects
            .filter(wallet__member__user=self.request.user)
            .prefetch_related("payments")
        )
