from django.urls import path

from .views import (
    CommissionCancelView,
    CommissionEntryDetailView,
    CommissionEntryListView,
    CommissionPayView,
    CommissionSummaryView,
    MemberMonthlySnapshotDetailView,
    MemberMonthlySnapshotListView,
    MonthlyCommissionCycleListView,
)

urlpatterns = [
    path(
        "cycles/",
        MonthlyCommissionCycleListView.as_view(),
        name="commission-cycles",
    ),
    path(
        "summary/",
        CommissionSummaryView.as_view(),
        name="commission-summary",
    ),
    path(
        "snapshots/",
        MemberMonthlySnapshotListView.as_view(),
        name="commission-snapshots",
    ),
    path(
        "snapshots/<int:pk>/",
        MemberMonthlySnapshotDetailView.as_view(),
        name="commission-snapshot-detail",
    ),
    path(
        "",
        CommissionEntryListView.as_view(),
        name="commission-list",
    ),
    path(
        "<int:pk>/",
        CommissionEntryDetailView.as_view(),
        name="commission-detail",
    ),
    path(
        "<int:pk>/pay/",
        CommissionPayView.as_view(),
        name="commission-pay",
    ),
    path(
        "<int:pk>/cancel/",
        CommissionCancelView.as_view(),
        name="commission-cancel",
    ),
]
