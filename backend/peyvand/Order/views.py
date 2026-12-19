from rest_framework.generics import ListAPIView, RetrieveAPIView, GenericAPIView

from django.core.exceptions import ValidationError as DjangoValidationError

from rest_framework.response import Response
from rest_framework import status
from rest_framework.exceptions import ValidationError as DRFValidationError

from Order.models import Order
from Order.serializers import (
    OrderListSerializer,
    OrderCreateSerializer,
    OrderDetailSerializer, OrderCancelSerializer,
)
from Order.services import create_order, cancel_order
from CustomerContact.permissions import IsApprovedActiveMember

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
            order = create_order(
                member=request.user,
                customer_contact=data["customer"],
                items=data["items"],
                payment_method=data["payment_method"],
                actor=request.user,
            )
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