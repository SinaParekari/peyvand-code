"""
Demo data seeder for the Payment app (Payment attempts & PayoutRequest).

Dependencies (must exist first):
    - MLMConfig.MLMSystemConfig (one active config with `min_payout_amount`)
    - user.User (at least one staff user with SUPER_ADMIN / MANAGER / OPERATOR role)
    - Member.MemberProfile (with Wallet balance — run Wallet/demo.py first)
    - Order.Order / Wallet.WalletTopUp (optional, for backfilling Payment attempts)

Creates idempotently (safe to run multiple times):
    - Payment attempts for any Orders/WalletTopUps that do not yet have one,
      plus a realistic FAILED retry attempt on selected online orders.
      (Never calls the live Zibal API.)
    - PayoutRequest records covering ALL 5 statuses via the real service layer:
        * PENDING  (wallet.reserved_balance increased)
        * APPROVED (reservation released, PAYOUT DEBIT LedgerEntry created)
        * REJECTED (reservation released, rejection_reason set)
        * PAID     (APPROVED -> PAID with unique tracking code & paid_at)
        * FAILED   (APPROVED -> FAILED, PAYOUT_REFUND CREDIT LedgerEntry created)

Note: If a demo member has no `iban` set yet, a deterministic valid Iranian
test IBAN (`IR` + 24 digits) is assigned so `create_payout_request` can run.

Usage in Django shell:
    from Payment.demo import create_demo_payments_and_payouts
    create_demo_payments_and_payouts()
"""

from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone

from Member.models import MemberProfile
from MLMConfig.models import MLMSystemConfig
from Order.models import Order
from Payment.models import Payment, PayoutRequest
from Payment.services import (
    approve_payout,
    create_payment_attempt,
    create_payout_request,
    mark_payout_as_failed,
    mark_payout_as_paid,
    mark_payment_failed,
    reject_payout,
)
from Wallet.models import Wallet, WalletTopUp

User = get_user_model()

ADMIN_ROLES = [
    User.Role.SUPER_ADMIN,
    User.Role.MANAGER,
    User.Role.OPERATOR,
]


def _get_admin_actor():
    return (
        User.objects.filter(role__in=ADMIN_ROLES, is_active=True)
        .order_by("date_joined", "pk")
        .first()
    )


def _ensure_member_iban(member: MemberProfile) -> str:
    if member.iban:
        return member.iban
    # Deterministic valid Iranian IBAN format: ^IR\d{24}$
    demo_iban = f"IR{10_000_000_000_000_000_000_000 + member.pk:024d}"
    member.iban = demo_iban
    member.save(update_fields=["iban", "updated_at"])
    return demo_iban


def _seed_missing_payment_attempts(admin_actor) -> dict:
    created = 0
    skipped = 0

    # 1. Backfill realistic FAILED retry attempts for online paid orders (for demo history).
    online_orders = (
        Order.objects.select_related("customer", "member__user")
        .filter(payment_method=Order.PaymentMethod.PUBLIC_MOCK_LINK)
        .order_by("pk")
    )

    for idx, order in enumerate(online_orders, start=1):
        retry_key = f"DEMO-PAY-RETRY:ORDER:{order.pk}"

        if idx % 3 == 0 and not Payment.objects.filter(idempotency_key=retry_key).exists():
            # Create a historical failed attempt record directly (order may already be PAID).
            Payment.objects.create(
                order=order,
                wallet_top_up=None,
                payment_method=Payment.PaymentMethod.ONLINE_MOCK_GATEWAY,
                payer_type=Payment.PayerType.CUSTOMER,
                amount=order.total_retail_price,
                status=Payment.Status.FAILED,
                provider="ZIBAL",
                provider_transaction_id=f"DEMO-RETRY-{order.pk}",
                idempotency_key=retry_key,
                failure_reason_code="202",
                failure_reason_message="[DEMO] First gateway attempt timed out before retry.",
            )
            created += 1

        has_any_payment = order.payments.exists()
        if has_any_payment:
            skipped += 1
            continue

        if order.status == Order.Status.PENDING:
            payment = create_payment_attempt(
                amount=order.total_retail_price,
                payment_method=Payment.PaymentMethod.ONLINE_MOCK_GATEWAY,
                gateway="ZIBAL",
                order=order,
                payer=order.customer,
                idempotency_key=f"DEMO-PAY-BACKFILL:ORDER:{order.pk}:PENDING",
            )
            payment.provider_transaction_id = f"DEMO-BACKFILL-ORD-{order.pk}"
            payment.save(update_fields=["provider_transaction_id"])
            created += 1

        elif order.status in {
            Order.Status.PAID,
            Order.Status.PROCESSING,
            Order.Status.SHIPPED,
            Order.Status.DELIVERED,
        }:
            if order.payments.filter(status=Payment.Status.SUCCESS).exists():
                skipped += 1
                continue
            Payment.objects.create(
                order=order,
                wallet_top_up=None,
                payment_method=Payment.PaymentMethod.ONLINE_MOCK_GATEWAY,
                payer_type=Payment.PayerType.CUSTOMER,
                amount=order.total_retail_price,
                status=Payment.Status.SUCCESS,
                provider="ZIBAL",
                provider_transaction_id=f"DEMO-BACKFILL-ORD-{order.pk}-OK",
                idempotency_key=f"DEMO-PAY-BACKFILL:ORDER:{order.pk}:SUCCESS",
                paid_at=order.paid_at or timezone.now(),
            )
            created += 1

    # 2. Ensure PENDING wallet top-ups have at least one Payment attempt.
    pending_topups = WalletTopUp.objects.select_related("wallet__member__user").filter(
        status=WalletTopUp.Status.PENDING
    )
    for topup in pending_topups:
        if topup.payments.exists():
            skipped += 1
            continue
        payment = create_payment_attempt(
            amount=topup.amount,
            payment_method=Payment.PaymentMethod.ONLINE_MOCK_GATEWAY,
            gateway="ZIBAL",
            wallet_top_up=topup,
            payer=topup.wallet.member.user,
            idempotency_key=f"DEMO-PAY-BACKFILL:TOPUP:{topup.pk}:PENDING",
        )
        payment.provider_transaction_id = f"DEMO-BACKFILL-TOPUP-{topup.pk}"
        payment.save(update_fields=["provider_transaction_id"])
        created += 1

    return {
        "payment_attempts_created": created,
        "payment_attempts_skipped": skipped,
    }


def _seed_payout_requests(admin_actor, member_limit: int = 8) -> dict:
    config = MLMSystemConfig.objects.filter(is_active=True).first()
    if config is None:
        return {
            "payouts_created": 0,
            "payouts_skipped": 0,
            "message": "No active MLMSystemConfig found. Create one before seeding payouts.",
        }

    if admin_actor is None:
        return {
            "payouts_created": 0,
            "payouts_skipped": 0,
            "message": "No active staff user (SUPER_ADMIN/MANAGER/OPERATOR) found.",
        }

    min_payout = config.min_payout_amount
    # Pick amounts guaranteed >= min_payout_amount.
    base = max(min_payout, Decimal("500000.00"))
    payout_plan = [
        (PayoutRequest.Status.PAID, base + Decimal("200000.00")),
        (PayoutRequest.Status.APPROVED, base + Decimal("150000.00")),
        (PayoutRequest.Status.PENDING, base + Decimal("100000.00")),
        (PayoutRequest.Status.REJECTED, base + Decimal("50000.00")),
        (PayoutRequest.Status.FAILED, base + Decimal("250000.00")),
    ]

    members = list(
        MemberProfile.objects.select_related("user")
        .filter(
            approval_status=MemberProfile.ApprovalStatus.APPROVED,
            membership_status=MemberProfile.MembershipStatus.ACTIVE,
            wallet__is_active=True,
        )
        .order_by("tree_depth", "pk")[:member_limit]
    )

    created = 0
    skipped = 0
    failed = 0
    errors = []

    for member_idx, member in enumerate(members, start=1):
        _ensure_member_iban(member)
        scenarios = payout_plan if member_idx <= 3 else payout_plan[:3]

        for slot_idx, (target_status, amount) in enumerate(scenarios, start=1):
            tracking_code = f"PAY-DEMO-M{member.pk:03d}-S{slot_idx:02d}"
            reject_marker = f"[DEMO-M{member.pk}-S{slot_idx}] Invalid IBAN holder name."
            fail_marker = f"[DEMO-M{member.pk}-S{slot_idx}] Bank transfer bounced."

            # Deterministic idempotency check per target status.
            if target_status == PayoutRequest.Status.PAID:
                exists = PayoutRequest.objects.filter(
                    payment_tracking_code=tracking_code
                ).exists()
            elif target_status == PayoutRequest.Status.REJECTED:
                exists = PayoutRequest.objects.filter(
                    member=member,
                    rejection_reason=reject_marker,
                ).exists()
            elif target_status == PayoutRequest.Status.FAILED:
                exists = PayoutRequest.objects.filter(
                    member=member,
                    failed_reason=fail_marker,
                ).exists()
            else:
                exists = PayoutRequest.objects.filter(
                    member=member,
                    status=target_status,
                    amount=amount,
                ).exists()

            if exists:
                skipped += 1
                continue

            wallet = Wallet.objects.get(member=member)
            available = wallet.balance - wallet.reserved_balance
            if available < amount:
                failed += 1
                errors.append(
                    f"Member #{member.pk} ({target_status}): insufficient available balance "
                    f"({available} < {amount})."
                )
                continue

            try:
                with transaction.atomic():
                    payout = create_payout_request(
                        member=member,
                        amount=amount,
                        actor=member.user,
                    )

                    if target_status == PayoutRequest.Status.APPROVED:
                        approve_payout(payout_request=payout, actor=admin_actor)

                    elif target_status == PayoutRequest.Status.PAID:
                        payout = approve_payout(payout_request=payout, actor=admin_actor)
                        paid_at = timezone.now() - timedelta(days=slot_idx * 3)
                        mark_payout_as_paid(
                            payout_request=payout,
                            actor=admin_actor,
                            external_reference=tracking_code,
                            paid_at=paid_at,
                        )

                    elif target_status == PayoutRequest.Status.REJECTED:
                        reject_payout(
                            payout_request=payout,
                            actor=admin_actor,
                            reason=reject_marker,
                        )

                    elif target_status == PayoutRequest.Status.FAILED:
                        payout = approve_payout(payout_request=payout, actor=admin_actor)
                        mark_payout_as_failed(
                            payout_request=payout,
                            actor=admin_actor,
                            reason=fail_marker,
                        )

                    created += 1

            except (ValidationError, PermissionDenied) as exc:
                failed += 1
                errors.append(f"Member #{member.pk} ({target_status}): {exc}")

    return {
        "payouts_created": created,
        "payouts_skipped": skipped,
        "payouts_failed": failed,
        "errors": errors[:10],
    }


def create_demo_payments_and_payouts(payout_member_limit: int = 8) -> dict:
    """
    Seed missing Payment attempts (including FAILED retries) and PayoutRequests
    across all 5 lifecycle statuses.
    """
    admin_actor = _get_admin_actor()
    payment_summary = _seed_missing_payment_attempts(admin_actor)
    payout_summary = _seed_payout_requests(
        admin_actor=admin_actor,
        member_limit=payout_member_limit,
    )
    return {
        **payment_summary,
        **payout_summary,
    }
