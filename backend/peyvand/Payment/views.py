from rest_framework.generics import ListAPIView, RetrieveAPIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.throttling import UserRateThrottle
from peyvand.throttles import PostScopedRateThrottle

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.exceptions import PermissionDenied

from CustomerContact.permissions import IsApprovedActiveMember
from Payment.models import PayoutRequest
from Payment.serializers import PayoutRequestCreateSerializer, PayoutRequestListSerializer, \
    PayoutRequestDetailSerializer
from Payment.services import create_payout_request

class PayoutRequestListCreateView(ListAPIView):
    serializer_class = PayoutRequestListSerializer
    permission_classes = [IsApprovedActiveMember]
    throttle_classes = [UserRateThrottle, PostScopedRateThrottle]
    throttle_scope = "payout_create"

    def get_queryset(self):
        return (
            PayoutRequest.objects
            .filter(member__user=self.request.user)
            .order_by("-created_at")
        )

    def post(self, request):
        serializer = PayoutRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            payout_request = create_payout_request(
                member=request.user.member_profile,
                amount=serializer.validated_data["amount"],
                actor=request.user,
            )

            return Response(
                {
                    "message": "Payout request created successfully.",
                    "id": payout_request.pk,
                    "amount": payout_request.amount,
                    "iban": payout_request.iban,
                    "status": payout_request.status,
                    "created_at": payout_request.created_at,
                },
                status=status.HTTP_201_CREATED,
            )

        except DjangoValidationError as exc:
            return Response(
                {"detail": exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )

        except PermissionDenied as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_403_FORBIDDEN,
            )

class PayoutRequestDetailView(RetrieveAPIView):
    serializer_class = PayoutRequestDetailSerializer
    permission_classes = [IsApprovedActiveMember]

    def get_queryset(self):
        return PayoutRequest.objects.filter(
            member__user=self.request.user
        )