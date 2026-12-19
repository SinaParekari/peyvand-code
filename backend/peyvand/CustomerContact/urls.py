from django.urls import path

from .views import (
    CustomerContactListView,

    CustomerOrderListView,
    CustomerContactCreateView, CustomerDetailUpdateView,
)

urlpatterns = [
    path("", CustomerContactListView.as_view(), name="customer-list"),
    path("create/", CustomerContactCreateView.as_view(), name="customer-create"),
    path(
        "<int:pk>/",
        CustomerDetailUpdateView.as_view(),
        name="customer-detail",
    ),    path("<int:pk>/orders/", CustomerOrderListView.as_view(), name="customer-orders"),

]