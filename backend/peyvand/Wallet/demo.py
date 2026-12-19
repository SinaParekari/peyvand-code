"""
Demo data seeder for the Wallet app.

Dependencies (must exist first):
    - Member.MemberProfile (created via Member/demo.py; wallets are ensured here)
    - user.User (optional staff actor for ledger audit trail)

Creates idempotently (safe to run multiple times):
    - Wallet rows for any MemberProfile missing one (via `create_wallet`)
    - Initial ADJUSTMENT CREDIT ledger entries so members can place WALLET orders
      and submit PayoutRequest records
    - WalletTopUp records across all 4 statuses:
        * SUCCESS (settled via a simulated ZIBAL Payment + `complete_topup`)
        * PENDING (awaiting payment)
        * CANCELLED (via `cancel_topup`)
        * FAILED (expired >24h ago via `fail_topup`)

Note: Does NOT call the live Zibal gateway. Payment records for SUCCESS top-ups
are created via `Payment.services.create_payment_attempt` and marked SUCCESS locally.

Usage in Django shell:
    from Wallet.demo import create_demo_wallets_and_topups
    create_demo_wallets_and_topups()
"""

from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from Member.models import MemberProfile
from Payment.models import Payment
from Payment.services import create_payment_attempt
from Wallet.models import LedgerEntry, Wallet, WalletTopUp
from Wallet.services import (
    cancel_topup,
    complete_topup,
    create_topup_request,
    create_wallet,
    credit_wallet,
    fail_topup,
)

User = get_user_model()

ADMIN_ROLES = [
    User.Role.SUPER_ADMIN,
    User.Role.MANAGER,
    User.Role.OPERATOR,
]

DEMO_INITIAL_CREDIT_BASE = 900_000_000
DEMO_TOPUP_SOURCE_MARKER = "DEMO-TOPUP"

TOPUP_PLAN = [
    ("SUCCESS", Decimal("5000000.00")),
    ("SUCCESS", Decimal("2500000.00")),
    ("PENDING", Decimal("1500000.00")),
    ("CANCELLED", Decimal("1000000.00")),
    ("FAILED", Decimal("750000.00")),
]


def _get_staff_actor():
    return (
        User.objects.filter(role__in=ADMIN_ROLES, is_active=True)
        .order_by("date_joined", "pk")
        .first()
    )


def _ensure_topup_marker_exists(wallet: Wallet, slot_index: int, status: str) -> bool:
    """
    Check whether the deterministic demo Payment/Ledger marker for a given
    wallet + top-up slot already exists, keeping repeated runs idempotent.
    """
    key = f"{DEMO_TOPUP_SOURCE_MARKER}:W{wallet.pk}:S{slot_index}:{status}"
    return Payment.objects.filter(idempotency_key=key).exists()


def create_demo_wallets_and_topups(
    initial_credit_amount: Decimal = Decimal("10000000.00"),
    topup_member_limit: int = 12,
) -> dict:
    """
    Seed wallets, initial ADJUSTMENT credits, and WalletTopUp lifecycle rows.
    """
    members = list(
        MemberProfile.objects.select_related("user")
        .filter(
            approval_status=MemberProfile.ApprovalStatus.APPROVED,
            membership_status=MemberProfile.MembershipStatus.ACTIVE,
        )
        .order_by("tree_depth", "pk")
    )

    staff_actor = _get_staff_actor()

    wallets_created = 0
    credits_created = 0
    credits_skipped = 0
    topups_created = 0
    topups_skipped = 0
    payments_created = 0

    for idx, member in enumerate(members, start=1):
        wallet, existed = (
            (Wallet.objects.get(member=member), True)
            if Wallet.objects.filter(member=member).exists()
            else (create_wallet(member=member), False)
        )
        if not existed:
            wallets_created += 1

        if not wallet.is_active:
            credits_skipped += 1
            continue

        # 1. Seed one deterministic ADJUSTMENT credit per member for wallet spending.
        seed_source_id = DEMO_INITIAL_CREDIT_BASE + member.pk
        seed_key = f"{LedgerEntry.SourceType.ADJUSTMENT}:{seed_source_id}:CREDIT"

        if LedgerEntry.objects.filter(idempotency_key=seed_key).exists():
            credits_skipped += 1
        else:
            # Vary balances realistically across members.
            bonus = Decimal(str((idx % 5) * 1_500_000))
            amount = initial_credit_amount + bonus
            credit_wallet(
                wallet=wallet,
                amount=amount,
                source_type=LedgerEntry.SourceType.ADJUSTMENT,
                source_id=seed_source_id,
                description=f"[DEMO] Initial development balance for member #{member.pk}",
                actor=staff_actor,
            )
            credits_created += 1

        # 2. Seed WalletTopUp records across all statuses for a subset of members.
        if idx > topup_member_limit:
            continue

        for slot_index, (target_status, amount) in enumerate(TOPUP_PLAN, start=1):
            if _ensure_topup_marker_exists(wallet, slot_index, target_status):
                topups_skipped += 1
                continue

            with transaction.atomic():
                top_up = create_topup_request(
                    member=member.user,
                    amount=amount,
                )
                topups_created += 1

                idempotency_key = (
                    f"{DEMO_TOPUP_SOURCE_MARKER}:W{wallet.pk}:S{slot_index}:{target_status}"
                )
                track_id = f"DEMO-TOPUP-{wallet.pk}-{slot_index}"

                payment = create_payment_attempt(
                    amount=amount,
                    payment_method=Payment.PaymentMethod.ONLINE_MOCK_GATEWAY,
                    gateway="ZIBAL",
                    wallet_top_up=top_up,
                    payer=member.user,
                    idempotency_key=idempotency_key,
                )
                payment.provider_transaction_id = track_id
                payment.save(update_fields=["provider_transaction_id"])
                payments_created += 1

                if target_status == WalletTopUp.Status.SUCCESS:
                    paid_at = timezone.now() - timedelta(days=slot_index * 2 + idx % 5)
                    payment.status = Payment.Status.SUCCESS
                    payment.paid_at = paid_at
                    payment.save(update_fields=["status", "paid_at"])

                    complete_topup(
                        wallet_top_up=top_up,
                        payment=payment,
                        actor=staff_actor or member.user,
                    )

                elif target_status == WalletTopUp.Status.CANCELLED:
                    payment.status = Payment.Status.CANCELLED
                    payment.failure_reason_code = "USER_CANCELLED"
                    payment.failure_reason_message = "[DEMO] Cancelled by member before payment."
                    payment.save(
                        update_fields=[
                            "status",
                            "failure_reason_code",
                            "failure_reason_message",
                        ]
                    )
                    cancel_topup(
                        wallet_top_up=top_up,
                        actor=member.user,
                        reason="[DEMO] Cancelled by member",
                    )

                elif target_status == WalletTopUp.Status.FAILED:
                    payment.status = Payment.Status.FAILED
                    payment.failure_reason_code = "202"
                    payment.failure_reason_message = "[DEMO] Gateway payment failed or expired."
                    payment.save(
                        update_fields=[
                            "status",
                            "failure_reason_code",
                            "failure_reason_message",
                        ]
                    )
                    # Backdate beyond 24h expiration required by `fail_topup`.
                    expired_at = timezone.now() - timedelta(hours=30 + idx)
                    WalletTopUp.objects.filter(pk=top_up.pk).update(created_at=expired_at)
                    top_up.refresh_from_db()
                    fail_topup(wallet_top_up=top_up)

                # PENDING leaves both top_up and payment PENDING.

    return {
        "wallets_created": wallets_created,
        "initial_credits_created": credits_created,
        "initial_credits_skipped": credits_skipped,
        "topups_created": topups_created,
        "topups_skipped": topups_skipped,
        "payments_created": payments_created,
    }
