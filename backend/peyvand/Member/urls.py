from django.urls import path

from .views import (
    ChangePasswordView,
    CurrentUserView,
    MemberRegistrationView,
    NetworkDirectMembersView,
    NetworkDownlineView,
    NetworkSummaryView,
    NetworkTreeView,
    NetworkUplinesView,
)

app_name = "member"

urlpatterns = [
    path(
        "members/",
        MemberRegistrationView.as_view(),
        name="member-registration",
    ),
    path("auth/me/", CurrentUserView.as_view(), name="current-user"),

    path(
        "auth/change-password/",
        ChangePasswordView.as_view(),
        name="change-password",
    ),

    path("network/summary/", NetworkSummaryView.as_view(), name="network-summary"),
    path("network/tree/", NetworkTreeView.as_view(), name="network-tree"),
    path("network/direct/", NetworkDirectMembersView.as_view(), name="network-direct"),
    path("network/downline/", NetworkDownlineView.as_view(), name="network-downline"),
    path("network/uplines/", NetworkUplinesView.as_view(), name="network-uplines"),
]