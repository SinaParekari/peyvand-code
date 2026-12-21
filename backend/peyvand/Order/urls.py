from django.urls import path
from Order.views import (
    OrderCancelAPIView,
    OrderDetailAPIView,
    OrderListAPIView,
    OrderSummaryAPIView,
    PublicOrderDetailAPIView,
    PublicOrderPayAPIView,
    PublicOrderZibalCallbackView,
)

urlpatterns = [
    path("", OrderListAPIView.as_view(), name="order-list"),
    path("summary/", OrderSummaryAPIView.as_view(), name="order-summary"),
    path("<int:pk>/", OrderDetailAPIView.as_view(), name="order-detail"),
    path(
        "<int:pk>/cancel/",
        OrderCancelAPIView.as_view(),
        name="order-cancel",
    ),
    path(
        "public/<uuid:token>/",
        PublicOrderDetailAPIView.as_view(),
        name="public-order-detail",
    ),
    path(
        "public/<uuid:token>/pay/",
        PublicOrderPayAPIView.as_view(),
        name="public-order-pay",
    ),
    path(
        "payments/zibal/callback/",
        PublicOrderZibalCallbackView.as_view(),
        name="order-zibal-callback",
    ),
]