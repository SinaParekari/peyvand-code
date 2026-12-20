
from django.urls import path

from .views import (
    PayoutRequestListCreateView, PayoutRequestDetailView)

urlpatterns = [
    path(
        "payouts/",
        PayoutRequestListCreateView.as_view(),
        name="payout-requests",
    ),
    path(
        "payouts/<int:pk>/",
        PayoutRequestDetailView.as_view(),
        name="payout-request-detail",
    ),
]