from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework.exceptions import ValidationError
from rest_framework.generics import ListAPIView, CreateAPIView, RetrieveUpdateAPIView
from rest_framework.permissions import IsAuthenticated

from .services import get_member_customers, get_member_customer_detail, get_member_customer_orders, \
    create_customer_contact
from .serializers import CustomerContactListSerializer, CustomerDetailSerializer, CustomerOrderListSerializer, \
    CustomerContactCreateSerializer

from .permissions import IsApprovedActiveMember

from rest_framework.pagination import LimitOffsetPagination

from .serializers import CustomerContactUpdateSerializer
from .services import update_customer_contact

class CustomerContactPagination(LimitOffsetPagination):
    default_limit = 10
    max_limit = 100

class CustomerContactCreateView(CreateAPIView):
    serializer_class = CustomerContactCreateSerializer
    permission_classes = [IsAuthenticated, IsApprovedActiveMember]

    def perform_create(self, serializer):
        try:
            customer = create_customer_contact(
                member=self.request.user,
                customer_data=serializer.validated_data,
            )
        except DjangoValidationError as exc:
            raise ValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            )

        serializer.instance = customer
class CustomerContactListView(ListAPIView):

    serializer_class = CustomerContactListSerializer

    permission_classes = [
        IsAuthenticated,
        IsApprovedActiveMember,
    ]

    pagination_class = CustomerContactPagination

    def get_queryset(self):

        search = self.request.query_params.get("search")

        return get_member_customers(
            member=self.request.user,
            search=search,
        )
class CustomerOrderListView(ListAPIView):
    serializer_class = CustomerOrderListSerializer
    permission_classes = [IsAuthenticated, IsApprovedActiveMember]
    pagination_class = CustomerContactPagination

    def get_queryset(self):
        return get_member_customer_orders(
            member=self.request.user,
            customer_id=self.kwargs["pk"],
        )
class CustomerDetailUpdateView(RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated, IsApprovedActiveMember]
    http_method_names = ["get", "patch", "options", "head"]

    def get_serializer_class(self):
        if self.request.method == "PATCH":
            return CustomerContactUpdateSerializer

        return CustomerDetailSerializer

    def get_object(self):
        return get_member_customer_detail(
            member=self.request.user,
            customer_id=self.kwargs["pk"],
        )

    def perform_update(self, serializer):
        try:
            customer = update_customer_contact(
                customer_contact=serializer.instance,
                data=serializer.validated_data,
                actor=self.request.user,
            )
        except DjangoValidationError as exc:
            raise ValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            )

        serializer.instance = customer

