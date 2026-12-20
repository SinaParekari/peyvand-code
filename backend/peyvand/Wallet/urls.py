
from django.urls import path

from .views import (
    MyWalletView,
    WalletTransactionsView,
    ZibalCallbackView,
    WalletTopUpCreateView,
)

urlpatterns = [
    path("me/", MyWalletView.as_view(), name="my-wallet"),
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
        WalletTopUpCreateView.as_view(),
        name="wallet-topup-create",
    ),
]