from urllib.parse import urlencode

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Count
from django.http import HttpResponseRedirect
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.generics import GenericAPIView, ListAPIView, RetrieveAPIView
from rest_framework.permissions import AllowAny
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle
from rest_framework.response import Response

from CustomerContact.permissions import IsApprovedActiveMember
from Order.models import Order
from Order.serializers import (
    OrderCancelSerializer,
    OrderCreateSerializer,
    OrderDetailSerializer,
    OrderListSerializer,
    OrderSummarySerializer,
    PublicOrderCallbackResponseSerializer,
    PublicOrderPayResponseSerializer,
    PublicOrderSerializer,
)
from Order.services import cancel_order, create_order, submit_order
from Payment.services import (
    confirm_payment,
    handle_payment_callback,
    initiate_order_payment,
)

class OrderDetailAPIView(RetrieveAPIView):
    serializer_class = OrderDetailSerializer
    permission_classes = [IsApprovedActiveMember]

    def get_queryset(self):
        return (
            Order.objects
            .filter(member=self.request.user.member_profile)
            .prefetch_related("items")
        )


class OrderListAPIView(ListAPIView):
    permission_classes = [IsApprovedActiveMember]

    def get_queryset(self):
        return (
            Order.objects
            .filter(member=self.request.user.member_profile)
            .select_related("customer")
            .order_by("-created_at")
        )

    def get_serializer_class(self):
        if self.request.method == "POST":
            return OrderCreateSerializer

        return OrderListSerializer

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        try:
            with transaction.atomic():
                order = create_order(
                    member=request.user,
                    customer_contact=data["customer"],
                    items=data["items"],
                    payment_method=data["payment_method"],
                    actor=request.user,
                )

                if order.payment_method == Order.PaymentMethod.WALLET:
                    submit_order(order=order, actor=request.user)
                    order.refresh_from_db()
        except DjangoValidationError as exc:
            detail = (
                exc.message_dict
                if hasattr(exc, "message_dict")
                else exc.messages
            )
            raise DRFValidationError(detail)

        response_serializer = OrderDetailSerializer(order)

        return Response(
            response_serializer.data,
            status=status.HTTP_201_CREATED,
        )

class OrderCancelAPIView(GenericAPIView):
    serializer_class = OrderCancelSerializer
    permission_classes = [IsApprovedActiveMember]

    def get_queryset(self):
        return Order.objects.filter(
            member=self.request.user.member_profile
        )

    def post(self, request, pk):
        order = self.get_queryset().filter(pk=pk).first()

        if order is None:
            return Response(
                {"detail": "Order not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            order = cancel_order(
                order=order,
                actor=request.user,
                reason=serializer.validated_data["reason"],
            )
        except DjangoValidationError as exc:
            detail = (
                exc.message_dict
                if hasattr(exc, "message_dict")
                else exc.messages
            )
            raise DRFValidationError(detail)

        return Response(
            OrderDetailSerializer(order).data,
            status=status.HTTP_200_OK,
        )


class OrderSummaryAPIView(GenericAPIView):
    serializer_class = OrderSummarySerializer
    permission_classes = [IsApprovedActiveMember]

    @extend_schema(
        summary="Get order counts grouped by status for the current member",
        responses={200: OrderSummarySerializer},
    )
    def get(self, request):
        counts = dict(
            Order.objects
            .filter(member=request.user.member_profile)
            .values("status")
            .annotate(total=Count("id"))
            .values_list("status", "total")
        )
        payload = {
            "total": sum(counts.values()),
            "pending": counts.get(Order.Status.PENDING, 0),
            "paid": counts.get(Order.Status.PAID, 0),
            "processing": counts.get(Order.Status.PROCESSING, 0),
            "shipped": counts.get(Order.Status.SHIPPED, 0),
            "delivered": counts.get(Order.Status.DELIVERED, 0),
            "cancelled": counts.get(Order.Status.CANCELLED, 0),
            "failed": counts.get(Order.Status.FAILED, 0),
        }
        return Response(
            OrderSummarySerializer(payload).data,
            status=status.HTTP_200_OK,
        )


class PublicOrderDetailAPIView(GenericAPIView):
    serializer_class = PublicOrderSerializer
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        summary="Get public customer-safe order details by payment token",
        responses={200: PublicOrderSerializer},
    )
    def get(self, request, token):
        order = (
            Order.objects
            .filter(public_payment_token=token)
            .prefetch_related("items")
            .first()
        )
        if order is None:
            return Response(
                {"detail": "Order not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(
            PublicOrderSerializer(order).data,
            status=status.HTTP_200_OK,
        )


class PublicOrderPayAPIView(GenericAPIView):
    serializer_class = PublicOrderPayResponseSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [AnonRateThrottle, ScopedRateThrottle]
    throttle_scope = "public_order_pay"

    @extend_schema(
        summary="Initiate Zibal test payment for a public order link",
        request=None,
        responses={201: PublicOrderPayResponseSerializer},
    )
    def post(self, request, token):
        order = (
            Order.objects
            .select_related("customer")
            .filter(public_payment_token=token)
            .first()
        )
        if order is None:
            return Response(
                {"detail": "Order not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if order.payment_method != Order.PaymentMethod.PUBLIC_MOCK_LINK:
            return Response(
                {"detail": "This order does not support public payment links."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if order.status != Order.Status.PENDING:
            return Response(
                {"detail": "Only pending orders can be paid."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            result = initiate_order_payment(
                order=order,
                gateway="ZIBAL",
                payer=order.customer,
                return_url=settings.ZIBAL_ORDER_CALLBACK_URL,
            )
        except DjangoValidationError as exc:
            detail = (
                exc.message_dict
                if hasattr(exc, "message_dict")
                else exc.messages
            )
            raise DRFValidationError(detail)
        except RuntimeError as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(
            {
                "payment_url": result["payment_url"],
                "track_id": str(result["track_id"]),
                "order_number": order.order_number,
                "amount": str(order.total_retail_price),
            },
            status=status.HTTP_201_CREATED,
        )


class PublicOrderZibalCallbackView(GenericAPIView):
    serializer_class = PublicOrderCallbackResponseSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = []

    def _build_frontend_redirect(
        self,
        *,
        success: bool,
        message: str,
        token: str = "",
        track_id: str = "",
        status_code: str = "",
        order_number: str = "",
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
        if order_number:
            params["orderNumber"] = str(order_number)
        if amount:
            params["amount"] = str(amount)

        base_url = settings.FRONTEND_URL.rstrip("/")
        if token:
            path = f"/pay/{token}/callback"
        else:
            path = "/orders/payments/zibal/callback"
        return HttpResponseRedirect(f"{base_url}{path}?{urlencode(params)}")

    @extend_schema(
        summary="Handle Zibal callback for public customer order payment",
        parameters=[
            OpenApiParameter(name="trackId", type=str, location=OpenApiParameter.QUERY),
            OpenApiParameter(name="success", type=str, location=OpenApiParameter.QUERY),
            OpenApiParameter(name="status", type=str, location=OpenApiParameter.QUERY),
            OpenApiParameter(name="orderId", type=str, location=OpenApiParameter.QUERY),
            OpenApiParameter(name="format", type=str, location=OpenApiParameter.QUERY),
        ],
        responses={200: PublicOrderCallbackResponseSerializer},
    )
    def get(self, request):
        query_dict = request.query_params.dict()
        track_id = query_dict.get("trackId", "")
        zibal_status = query_dict.get("status", "")
        wants_json = query_dict.get("format") == "json"

        payment = None
        order = None

        try:
            result = handle_payment_callback(
                gateway_name="ZIBAL",
                payload=query_dict,
            )

            payment = result.get("payment")
            if payment is None or payment.order_id is None:
                raise DRFValidationError("Payment does not belong to an order.")

            order = (
                Order.objects
                .filter(pk=payment.order_id)
                .only("public_payment_token", "order_number", "total_retail_price")
                .first()
            )
            if order is None:
                raise DRFValidationError("Order not found for this payment.")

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
            token = str(order.public_payment_token)
            order_number = order.order_number
            amount = str(payment.amount)

            if wants_json:
                return Response(
                    {
                        "success": success,
                        "message": message,
                        "order_number": order_number,
                        "track_id": str(track_id),
                        "amount": amount,
                    },
                    status=status.HTTP_200_OK,
                )

            return self._build_frontend_redirect(
                success=success,
                message=message,
                token=token,
                track_id=track_id,
                status_code=zibal_status,
                order_number=order_number,
                amount=amount,
            )

        except (DRFValidationError, DjangoValidationError) as exc:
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
                token=str(order.public_payment_token) if order else "",
                track_id=track_id,
                status_code=zibal_status,
                order_number=order.order_number if order else "",
                amount=str(payment.amount) if payment else "",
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
                token=str(order.public_payment_token) if order else "",
                track_id=track_id,
                status_code=zibal_status,
                order_number=order.order_number if order else "",
                amount=str(payment.amount) if payment else "",
            )