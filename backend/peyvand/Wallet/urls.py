
from django.urls import path

from .views import (
    MyWalletView,
    WalletSummaryView,
    WalletTransactionsView,
    ZibalCallbackView,
    WalletTopUpListCreateView,
    WalletTopUpDetailView
)

urlpatterns = [
    path("me/", MyWalletView.as_view(), name="my-wallet"),
    path("summary/", WalletSummaryView.as_view(), name="wallet-summary"),
    path(
        "transactions/",
        WalletTransactionsView.as_view(),
        name="wallet-transactions",
    ),
    path(
        "payments/zibal/callback/",
        ZibalCallbackView.as_view(),
        name="zibal-callback",
    ),
    path(
        "topups/",
        WalletTopUpListCreateView.as_view(),
        name="wallet-topups",
    ),

    path(
        "topups/<int:pk>/",
        WalletTopUpDetailView.as_view(),
        name="wallet-topup-detail",
    ),
]