from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.generics import GenericAPIView, ListAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Notification
from .serializers import (
    MarkAllReadResponseSerializer,
    NotificationSerializer,
    UnreadCountSerializer,
)
from .services import (
    get_unread_count,
    get_user_notifications,
    mark_all_notifications_read,
    mark_notification_read,
)


def _is_truthy(value: str | None) -> bool:
    return (value or "").strip().lower() in {"true", "1", "yes"}


class NotificationListAPIView(ListAPIView):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="List notifications for the authenticated user",
        parameters=[
            OpenApiParameter(
                name="unread_only",
                type=bool,
                location=OpenApiParameter.QUERY,
                description="Filter to unread notifications only.",
            ),
            OpenApiParameter(
                name="category",
                type=str,
                location=OpenApiParameter.QUERY,
                description="Optional category filter (ORDER, WALLET, PAYOUT, COMMISSION, RANK, NETWORK, ACCOUNT, SYSTEM).",
            ),
        ],
        responses={200: NotificationSerializer(many=True)},
    )
    def get_queryset(self):
        unread_only = _is_truthy(self.request.query_params.get("unread_only"))
        category = (self.request.query_params.get("category") or "").strip().upper() or None
        valid_categories = set(Notification.Category.values)
        if category and category not in valid_categories:
            return Notification.objects.none()
        return get_user_notifications(
            user=self.request.user,
            unread_only=unread_only,
            category=category,
        )

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        if isinstance(response.data, dict):
            response.data["unread_count"] = get_unread_count(user=request.user)
        return response


class NotificationUnreadCountAPIView(GenericAPIView):
    serializer_class = UnreadCountSerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Get unread notification count for the authenticated user",
        responses={200: UnreadCountSerializer},
    )
    def get(self, request):
        count = get_unread_count(user=request.user)
        return Response(
            UnreadCountSerializer({"unread_count": count}).data,
            status=status.HTTP_200_OK,
        )


class NotificationMarkReadAPIView(GenericAPIView):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Mark a single notification as read",
        request=None,
        responses={200: NotificationSerializer},
    )
    def post(self, request, pk: int):
        notification = mark_notification_read(user=request.user, notification_id=pk)
        if notification is None:
            raise NotFound("Notification not found.")
        return Response(
            NotificationSerializer(notification).data,
            status=status.HTTP_200_OK,
        )


class NotificationMarkAllReadAPIView(GenericAPIView):
    serializer_class = MarkAllReadResponseSerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary="Mark all unread notifications as read",
        request=None,
        responses={200: MarkAllReadResponseSerializer},
    )
    def post(self, request):
        updated = mark_all_notifications_read(user=request.user)
        return Response(
            MarkAllReadResponseSerializer(
                {"updated_count": updated, "unread_count": 0}
            ).data,
            status=status.HTTP_200_OK,
        )
