from django.urls import path
from Order.views import OrderListAPIView, OrderDetailAPIView, OrderCancelAPIView

urlpatterns = [
    path("", OrderListAPIView.as_view(), name="order-list"),
    path("<int:pk>/", OrderDetailAPIView.as_view(), name="order-detail"),
    path(
        "<int:pk>/cancel/",
        OrderCancelAPIView.as_view(),
        name="order-cancel",
    ),
]