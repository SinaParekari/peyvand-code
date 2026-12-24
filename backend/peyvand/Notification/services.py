import logging
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.utils import timezone

from .models import Notification

logger = logging.getLogger(__name__)


def _fmt_amount(amount) -> str:
    try:
        return f"{Decimal(amount or 0):,.0f}"
    except Exception:
        return str(amount)


def _persist_notification(
    *,
    recipient_id,
    category: str,
    level: str,
    title: str,
    message: str,
    action_url: str = "",
    metadata: dict | None = None,
    dedupe_key: str | None = None,
) -> Notification | None:
    try:
        if dedupe_key:
            notification, _ = Notification.objects.get_or_create(
                dedupe_key=dedupe_key,
                defaults={
                    "recipient_id": recipient_id,
                    "category": category,
                    "level": level,
                    "title": title[:160],
                    "message": message,
                    "action_url": action_url[:255],
                    "metadata": metadata or {},
                },
            )
            return notification

        return Notification.objects.create(
            recipient_id=recipient_id,
            category=category,
            level=level,
            title=title[:160],
            message=message,
            action_url=action_url[:255],
            metadata=metadata or {},
        )
    except IntegrityError:
        if dedupe_key:
            return Notification.objects.filter(dedupe_key=dedupe_key).first()
        logger.exception("IntegrityError while creating notification.")
        return None
    except Exception:
        logger.exception("Unexpected error while creating notification.")
        return None


def create_notification(
    *,
    recipient,
    category: str,
    title: str,
    message: str,
    level: str = Notification.Level.INFO,
    action_url: str = "",
    metadata: dict | None = None,
    dedupe_key: str | None = None,
    on_commit: bool = True,
) -> Notification | None:
    """
    Create an in-app notification for a user.
    When `on_commit=True` (default), creation runs after the enclosing DB
    transaction commits so rolled-back transactions never send phantom alerts
    and notification errors never break financial operations.
    """
    if recipient is None:
        return None

    recipient_id = getattr(recipient, "pk", recipient)
    if not recipient_id:
        return None

    payload = {
        "recipient_id": recipient_id,
        "category": category,
        "level": level,
        "title": title,
        "message": message,
        "action_url": action_url,
        "metadata": metadata or {},
        "dedupe_key": dedupe_key,
    }

    if on_commit:
        transaction.on_commit(lambda: _persist_notification(**payload))
        return None

    return _persist_notification(**payload)


def notify_member(
    *,
    member,
    category: str,
    title: str,
    message: str,
    level: str = Notification.Level.INFO,
    action_url: str = "",
    metadata: dict | None = None,
    dedupe_key: str | None = None,
    on_commit: bool = True,
) -> Notification | None:
    if member is None:
        return None
    recipient_id = getattr(member, "user_id", None)
    if not recipient_id:
        user = getattr(member, "user", None)
        recipient_id = getattr(user, "pk", None)
    if not recipient_id:
        return None
    return create_notification(
        recipient=recipient_id,
        category=category,
        level=level,
        title=title,
        message=message,
        action_url=action_url,
        metadata=metadata,
        dedupe_key=dedupe_key,
        on_commit=on_commit,
    )


# ---------------------------------------------------------------------------
# Read / update helpers
# ---------------------------------------------------------------------------

def get_user_notifications(*, user, unread_only: bool = False, category: str | None = None):
    qs = Notification.objects.filter(recipient=user).order_by("-created_at", "-id")
    if unread_only:
        qs = qs.filter(is_read=False)
    if category:
        qs = qs.filter(category=category)
    return qs


def get_unread_count(*, user) -> int:
    return Notification.objects.filter(recipient=user, is_read=False).count()


def mark_notification_read(*, user, notification_id: int) -> Notification | None:
    notification = Notification.objects.filter(
        pk=notification_id,
        recipient=user,
    ).first()
    if notification is None:
        return None
    if not notification.is_read:
        notification.is_read = True
        notification.read_at = timezone.now()
        notification.save(update_fields=["is_read", "read_at"])
    return notification


def mark_all_notifications_read(*, user) -> int:
    return Notification.objects.filter(
        recipient=user,
        is_read=False,
    ).update(is_read=True, read_at=timezone.now())


# ---------------------------------------------------------------------------
# Domain notification builders (Persian member-facing copy)
# ---------------------------------------------------------------------------

def notify_order_paid(*, order) -> None:
    notify_member(
        member=order.member,
        category=Notification.Category.ORDER,
        level=Notification.Level.SUCCESS,
        title=f"پرداخت موفق سفارش {order.order_number}",
        message=(
            f"پرداخت سفارش {order.order_number} به مبلغ "
            f"{_fmt_amount(order.total_retail_price)} تومان تایید شد."
        ),
        action_url=f"/orders/{order.pk}",
        metadata={"order_id": order.pk, "order_number": order.order_number},
        dedupe_key=f"order:{order.pk}:paid",
    )


def notify_order_processing(*, order) -> None:
    notify_member(
        member=order.member,
        category=Notification.Category.ORDER,
        level=Notification.Level.INFO,
        title=f"سفارش {order.order_number} در حال آماده‌سازی است",
        message=f"سفارش {order.order_number} وارد مرحله آماده‌سازی و بسته‌بندی شد.",
        action_url=f"/orders/{order.pk}",
        metadata={"order_id": order.pk, "order_number": order.order_number},
        dedupe_key=f"order:{order.pk}:processing",
    )


def notify_order_shipped(*, order) -> None:
    tracking = f" کد رهگیری مرسوله: {order.tracking_code}" if order.tracking_code else ""
    notify_member(
        member=order.member,
        category=Notification.Category.ORDER,
        level=Notification.Level.INFO,
        title=f"ارسال سفارش {order.order_number}",
        message=f"سفارش {order.order_number} ارسال شد.{tracking}",
        action_url=f"/orders/{order.pk}",
        metadata={
            "order_id": order.pk,
            "order_number": order.order_number,
            "tracking_code": order.tracking_code or "",
        },
        dedupe_key=f"order:{order.pk}:shipped",
    )


def notify_order_delivered(*, order) -> None:
    notify_member(
        member=order.member,
        category=Notification.Category.ORDER,
        level=Notification.Level.SUCCESS,
        title=f"تحویل موفق سفارش {order.order_number}",
        message=f"سفارش {order.order_number} با موفقیت به مشتری تحویل داده شد.",
        action_url=f"/orders/{order.pk}",
        metadata={"order_id": order.pk, "order_number": order.order_number},
        dedupe_key=f"order:{order.pk}:delivered",
    )


def notify_retail_profit_credited(*, order, amount) -> None:
    notify_member(
        member=order.member,
        category=Notification.Category.WALLET,
        level=Notification.Level.SUCCESS,
        title=f"واریز سود خرده‌فروشی سفارش {order.order_number}",
        message=(
            f"مبلغ {_fmt_amount(amount)} تومان بابت سود خرده‌فروشی سفارش "
            f"{order.order_number} به کیف پول شما واریز شد."
        ),
        action_url="/wallet",
        metadata={
            "order_id": order.pk,
            "order_number": order.order_number,
            "amount": str(amount),
        },
        dedupe_key=f"order:{order.pk}:retail_profit_credited",
    )


def notify_order_cancelled(*, order, reason: str = "") -> None:
    suffix = f" دلیل: {reason.strip()}" if reason and reason.strip() else ""
    notify_member(
        member=order.member,
        category=Notification.Category.ORDER,
        level=Notification.Level.WARNING,
        title=f"لغو سفارش {order.order_number}",
        message=f"سفارش {order.order_number} لغو شد.{suffix}",
        action_url=f"/orders/{order.pk}",
        metadata={"order_id": order.pk, "order_number": order.order_number},
        dedupe_key=f"order:{order.pk}:cancelled",
    )


def notify_topup_completed(*, wallet_top_up) -> None:
    notify_member(
        member=wallet_top_up.wallet.member,
        category=Notification.Category.WALLET,
        level=Notification.Level.SUCCESS,
        title="شارژ کیف پول با موفقیت انجام شد",
        message=(
            f"مبلغ {_fmt_amount(wallet_top_up.amount)} تومان "
            f"(کد پیگیری {wallet_top_up.reference_code}) به کیف پول شما اضافه شد."
        ),
        action_url="/wallet",
        metadata={
            "topup_id": wallet_top_up.pk,
            "reference_code": str(wallet_top_up.reference_code),
            "amount": str(wallet_top_up.amount),
        },
        dedupe_key=f"topup:{wallet_top_up.pk}:success",
    )


def notify_topup_failed(*, wallet_top_up, expired: bool = False) -> None:
    title = "انقضای درخواست شارژ کیف پول" if expired else "شارژ کیف پول ناموفق بود"
    body = (
        f"درخواست شارژ {wallet_top_up.reference_code} به مبلغ "
        f"{_fmt_amount(wallet_top_up.amount)} تومان به دلیل اتمام مهلت پرداخت منقضی شد."
        if expired
        else f"درخواست شارژ {wallet_top_up.reference_code} به مبلغ "
        f"{_fmt_amount(wallet_top_up.amount)} تومان ناموفق بود."
    )
    notify_member(
        member=wallet_top_up.wallet.member,
        category=Notification.Category.WALLET,
        level=Notification.Level.WARNING if expired else Notification.Level.ERROR,
        title=title,
        message=body,
        action_url=f"/wallet/top-up/{wallet_top_up.pk}",
        metadata={
            "topup_id": wallet_top_up.pk,
            "reference_code": str(wallet_top_up.reference_code),
        },
        dedupe_key=f"topup:{wallet_top_up.pk}:failed",
    )


def notify_payment_failed(*, payment) -> None:
    if payment.order_id is not None and payment.order is not None:
        order = payment.order
        notify_member(
            member=order.member,
            category=Notification.Category.ORDER,
            level=Notification.Level.ERROR,
            title=f"پرداخت سفارش {order.order_number} ناموفق بود",
            message=(
                f"تراکنش پرداخت سفارش {order.order_number} به مبلغ "
                f"{_fmt_amount(payment.amount)} تومان تایید نشد."
            ),
            action_url=f"/orders/{order.pk}",
            metadata={"order_id": order.pk, "payment_id": payment.pk},
            dedupe_key=f"payment:{payment.pk}:failed",
        )
    elif payment.wallet_top_up_id is not None and payment.wallet_top_up is not None:
        topup = payment.wallet_top_up
        notify_member(
            member=topup.wallet.member,
            category=Notification.Category.WALLET,
            level=Notification.Level.ERROR,
            title="پرداخت شارژ کیف پول ناموفق بود",
            message=(
                f"تراکنش شارژ {topup.reference_code} به مبلغ "
                f"{_fmt_amount(payment.amount)} تومان ناموفق بود."
            ),
            action_url=f"/wallet/top-up/{topup.pk}",
            metadata={"topup_id": topup.pk, "payment_id": payment.pk},
            dedupe_key=f"payment:{payment.pk}:failed",
        )


def notify_payout_approved(*, payout_request) -> None:
    notify_member(
        member=payout_request.member,
        category=Notification.Category.PAYOUT,
        level=Notification.Level.SUCCESS,
        title=f"تایید درخواست برداشت #{payout_request.pk}",
        message=(
            f"درخواست برداشت به مبلغ {_fmt_amount(payout_request.amount)} تومان "
            f"تایید و از موجودی کیف پول کسر شد. پس از واریز بانکی اطلاع‌رسانی می‌شود."
        ),
        action_url="/payouts",
        metadata={"payout_id": payout_request.pk, "amount": str(payout_request.amount)},
        dedupe_key=f"payout:{payout_request.pk}:approved",
    )


def notify_payout_rejected(*, payout_request, reason: str) -> None:
    notify_member(
        member=payout_request.member,
        category=Notification.Category.PAYOUT,
        level=Notification.Level.ERROR,
        title=f"رد درخواست برداشت #{payout_request.pk}",
        message=(
            f"درخواست برداشت به مبلغ {_fmt_amount(payout_request.amount)} تومان رد شد "
            f"و مبلغ رزروشده آزاد گردید. دلیل: {reason}"
        ),
        action_url="/payouts",
        metadata={"payout_id": payout_request.pk, "amount": str(payout_request.amount)},
        dedupe_key=f"payout:{payout_request.pk}:rejected",
    )


def notify_payout_paid(*, payout_request) -> None:
    notify_member(
        member=payout_request.member,
        category=Notification.Category.PAYOUT,
        level=Notification.Level.SUCCESS,
        title=f"واریز درخواست برداشت #{payout_request.pk}",
        message=(
            f"مبلغ {_fmt_amount(payout_request.amount)} تومان "
            f"به شماره شبای ثبت‌شده شما واریز شد."
        ),
        action_url="/payouts",
        metadata={"payout_id": payout_request.pk, "amount": str(payout_request.amount)},
        dedupe_key=f"payout:{payout_request.pk}:paid",
    )


def notify_payout_failed(*, payout_request, reason: str) -> None:
    notify_member(
        member=payout_request.member,
        category=Notification.Category.PAYOUT,
        level=Notification.Level.ERROR,
        title=f"ناموفق بودن واریز برداشت #{payout_request.pk}",
        message=(
            f"واریز درخواست برداشت به مبلغ {_fmt_amount(payout_request.amount)} تومان "
            f"ناموفق بود و مبلغ به کیف پول شما بازگردانده شد. دلیل: {reason}"
        ),
        action_url="/payouts",
        metadata={"payout_id": payout_request.pk, "amount": str(payout_request.amount)},
        dedupe_key=f"payout:{payout_request.pk}:failed",
    )


def notify_cycle_finalized(*, member, cycle, total_commission, credited: bool = False) -> None:
    status_text = (
        "و به کیف پول شما واریز شد."
        if credited
        else "و در بخش پورسانت‌ها ثبت گردید."
    )
    notify_member(
        member=member,
        category=Notification.Category.COMMISSION,
        level=Notification.Level.SUCCESS,
        title=f"نهایی‌سازی دوره پورسانت {cycle.period}",
        message=(
            f"دوره پورسانت {cycle.period} نهایی شد. "
            f"مجموع پورسانت شما {_fmt_amount(total_commission)} تومان است {status_text}"
        ),
        action_url="/commissions",
        metadata={
            "cycle_id": cycle.pk,
            "period": cycle.period,
            "total_commission": str(total_commission),
            "credited": bool(credited),
        },
        dedupe_key=f"cycle:{cycle.pk}:member:{member.pk}:finalized",
    )


def notify_rank_changed(*, member, cycle, new_rank_name: str | None) -> None:
    if new_rank_name:
        title = f"ارتقا به رتبه {new_rank_name}"
        message = f"در پایان دوره {cycle.period}، رتبه فعلی شما به «{new_rank_name}» به‌روزرسانی شد."
        level = Notification.Level.SUCCESS
    else:
        title = f"تغییر وضعیت رتبه در دوره {cycle.period}"
        message = f"در پایان دوره {cycle.period}، رتبه فعلی شما به «بدون رتبه» تغییر یافت."
        level = Notification.Level.WARNING

    notify_member(
        member=member,
        category=Notification.Category.RANK,
        level=level,
        title=title,
        message=message,
        action_url="/rank",
        metadata={
            "cycle_id": cycle.pk,
            "period": cycle.period,
            "rank": new_rank_name,
        },
        dedupe_key=f"cycle:{cycle.pk}:member:{member.pk}:rank_changed:{new_rank_name or 'none'}",
    )


def notify_direct_referral_joined(*, sponsor, new_member) -> None:
    full_name = f"{new_member.user.first_name or ''} {new_member.user.last_name or ''}".strip()
    label = full_name or new_member.referral_code
    notify_member(
        member=sponsor,
        category=Notification.Category.NETWORK,
        level=Notification.Level.INFO,
        title="عضویت جدید در سطح اول شبکه",
        message=(
            f"عضو جدید «{label}» با کد معرف شما ({new_member.referral_code}) ثبت‌نام کرد "
            f"و در انتظار تایید عضویت است."
        ),
        action_url="/network",
        metadata={
            "new_member_id": new_member.pk,
            "referral_code": new_member.referral_code,
        },
        dedupe_key=f"network:direct_joined:{new_member.pk}",
    )


def notify_member_activated(*, member) -> None:
    notify_member(
        member=member,
        category=Notification.Category.ACCOUNT,
        level=Notification.Level.SUCCESS,
        title="حساب عضویت شما فعال شد",
        message="عضویت شما در شبکه پیوند فعال است و می‌توانید از تمامی امکانات پنل استفاده کنید.",
        action_url="/",
        metadata={"member_id": member.pk},
    )


def notify_member_deactivated(*, member, reason: str | None = None) -> None:
    suffix = f" دلیل: {reason.strip()}" if reason and reason.strip() else ""
    notify_member(
        member=member,
        category=Notification.Category.ACCOUNT,
        level=Notification.Level.WARNING,
        title="غیرفعال شدن حساب عضویت",
        message=f"حساب عضویت شما موقتاً غیرفعال شد.{suffix}",
        action_url="/profile",
        metadata={"member_id": member.pk},
    )


def notify_sponsor_changed(*, member, old_sponsor, new_sponsor) -> None:
    new_name = (
        f"{new_sponsor.user.first_name or ''} {new_sponsor.user.last_name or ''}".strip()
        or new_sponsor.referral_code
        if new_sponsor is not None
        else "بدون حامی (ریشه)"
    )
    notify_member(
        member=member,
        category=Notification.Category.NETWORK,
        level=Notification.Level.INFO,
        title="تغییر حامی مستقیم حساب",
        message=f"حامی مستقیم شما در ساختار شبکه به «{new_name}» تغییر یافت.",
        action_url="/profile",
        metadata={"member_id": member.pk},
    )
    if new_sponsor is not None:
        member_name = (
            f"{member.user.first_name or ''} {member.user.last_name or ''}".strip()
            or member.referral_code
        )
        notify_member(
            member=new_sponsor,
            category=Notification.Category.NETWORK,
            level=Notification.Level.INFO,
            title="انتقال عضو به زیرمجموعه مستقیم شما",
            message=f"عضو «{member_name}» ({member.referral_code}) به زیرمجموعه مستقیم شما منتقل شد.",
            action_url="/network",
            metadata={"member_id": member.pk},
        )
