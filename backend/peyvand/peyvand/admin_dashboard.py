from decimal import Decimal

from django.db.models import Sum
from django.urls import reverse_lazy

from .admin_i18n import tr


def _safe_int(value) -> int:
    return int(value or 0)


def _format_money(value) -> str:
    amount = Decimal(value or 0)
    return f"{amount:,.0f}"


def pending_payouts_badge(request) -> str:
    from Payment.models import PayoutRequest

    count = PayoutRequest.objects.filter(status=PayoutRequest.Status.PENDING).count()
    return str(count) if count else ""


def pending_members_badge(request) -> str:
    from Member.models import MemberProfile

    count = MemberProfile.objects.filter(
        approval_status=MemberProfile.ApprovalStatus.PENDING
    ).count()
    return str(count) if count else ""


def awaiting_orders_badge(request) -> str:
    from Order.models import Order

    count = Order.objects.filter(
        status__in=[Order.Status.PAID, Order.Status.PROCESSING]
    ).count()
    return str(count) if count else ""


def dashboard_callback(request, context):
    from Commission.models import MonthlyCommissionCycle
    from Member.models import MemberProfile
    from Order.models import Order
    from Payment.models import PayoutRequest
    from Wallet.models import Wallet

    approved_members = MemberProfile.objects.filter(
        approval_status=MemberProfile.ApprovalStatus.APPROVED,
        membership_status=MemberProfile.MembershipStatus.ACTIVE,
    ).count()
    pending_members = MemberProfile.objects.filter(
        approval_status=MemberProfile.ApprovalStatus.PENDING
    ).count()

    orders_to_fulfill = Order.objects.filter(
        status__in=[Order.Status.PAID, Order.Status.PROCESSING]
    ).count()
    delivered_orders = Order.objects.filter(status=Order.Status.DELIVERED).count()

    pending_payout_qs = PayoutRequest.objects.filter(status=PayoutRequest.Status.PENDING)
    pending_payout_count = pending_payout_qs.count()
    pending_payout_total = pending_payout_qs.aggregate(total=Sum("amount"))["total"] or Decimal("0")

    wallet_total = (
        Wallet.objects.filter(is_active=True).aggregate(total=Sum("balance"))["total"]
        or Decimal("0")
    )

    latest_cycle = MonthlyCommissionCycle.objects.order_by("-period").first()

    recent_orders = (
        Order.objects.select_related("member__user", "customer")
        .order_by("-created_at")[:5]
    )
    recent_payouts = (
        PayoutRequest.objects.select_related("member__user")
        .filter(status=PayoutRequest.Status.PENDING)
        .order_by("-created_at")[:5]
    )

    context.update(
        {
            "kpi_cards": [
                {
                    "title": tr("اعضای فعال", "Active Members"),
                    "value": f"{_safe_int(approved_members):,}",
                    "subtitle": tr(
                        f"{pending_members} در انتظار تایید",
                        f"{pending_members} pending approval",
                    ),
                    "url": reverse_lazy("admin:Member_memberprofile_changelist"),
                },
                {
                    "title": tr("سفارش‌های نیازمند پردازش", "Orders To Fulfill"),
                    "value": f"{_safe_int(orders_to_fulfill):,}",
                    "subtitle": tr(
                        f"{delivered_orders:,} سفارش تحویل‌شده",
                        f"{delivered_orders:,} delivered total",
                    ),
                    "url": reverse_lazy("admin:Order_order_changelist"),
                },
                {
                    "title": tr("برداشت‌های در انتظار", "Pending Payouts"),
                    "value": f"{_safe_int(pending_payout_count):,}",
                    "subtitle": tr(
                        f"{_format_money(pending_payout_total)} تومان",
                        f"{_format_money(pending_payout_total)} Toman",
                    ),
                    "url": reverse_lazy("admin:Payment_payoutrequest_changelist"),
                },
                {
                    "title": tr("مجموع موجودی کیف پول‌ها", "Active Wallet Balance"),
                    "value": f"{_format_money(wallet_total)}",
                    "subtitle": (
                        tr(
                            f"دوره {latest_cycle.period} · {latest_cycle.status}",
                            f"Cycle {latest_cycle.period} · {latest_cycle.status}",
                        )
                        if latest_cycle
                        else tr("هنوز دوره‌ای ثبت نشده", "No commission cycle yet")
                    ),
                    "url": reverse_lazy("admin:Wallet_wallet_changelist"),
                },
            ],
            "recent_orders": recent_orders,
            "recent_payouts": recent_payouts,
            "admin_labels": {
                "recent_orders": tr("سفارش‌های اخیر", "Recent Orders"),
                "pending_payouts": tr("درخواست‌های برداشت در انتظار", "Pending Payout Requests"),
                "view_all": tr("مشاهده همه", "View all"),
                "order": tr("سفارش", "Order"),
                "member": tr("عضو", "Member"),
                "status": tr("وضعیت", "Status"),
                "amount": tr("مبلغ", "Amount"),
                "id": tr("شناسه", "ID"),
                "iban": tr("شماره شبا", "IBAN"),
                "no_orders": tr("هنوز سفارشی ثبت نشده است.", "No orders yet."),
                "no_payouts": tr("درخواست برداشت معلقی وجود ندارد.", "No pending payout requests."),
            },
        }
    )
    return context
