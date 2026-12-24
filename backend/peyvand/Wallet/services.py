
import logging
from django.db import transaction, IntegrityError
from decimal import Decimal

from Member.models import MemberProfile
from django.core.exceptions import ValidationError
from .models import Wallet, LedgerEntry, WalletTopUp
from Payment.models import Payment
from django.contrib.auth import get_user_model
from datetime import timedelta
from django.db import transaction
from django.utils import timezone



User = get_user_model()
logger = logging.getLogger(__name__)


#region wallet services
def generate_idempotency_key(
    source_type: str,
    source_id: int,
    entry_type: str,
) -> str:

    return f"{source_type}:{source_id}:{entry_type}"


@transaction.atomic
def expire_topups() -> int:
    expiration_time = timezone.now() - timedelta(hours=24)

    expired_topups = (
        WalletTopUp.objects
        .select_for_update()
        .filter(
            status=WalletTopUp.Status.PENDING,
            created_at__lte=expiration_time,
        )
        .exclude(
            payments__status__in=[
                Payment.Status.PENDING,
                Payment.Status.SUCCESS,
            ]
        )
    )

    expired_list = list(expired_topups.select_related("wallet__member"))
    if not expired_list:
        return 0

    expired_ids = [t.pk for t in expired_list]
    updated_count = WalletTopUp.objects.filter(pk__in=expired_ids).update(
        status=WalletTopUp.Status.FAILED
    )

    from Notification.services import notify_topup_failed
    for topup in expired_list:
        notify_topup_failed(wallet_top_up=topup, expired=True)

    logger.info(
        "wallet.topups_expired count=%s topup_ids=%s",
        updated_count,
        expired_ids,
    )

    return updated_count

@transaction.atomic
def create_wallet(member: MemberProfile) -> Wallet:
    wallet, created = Wallet.objects.get_or_create(
        member=member,
    )

    if created:
        logger.info(
            "wallet.created wallet_id=%s member_id=%s",
            wallet.pk,
            member.pk,
        )

    return wallet


def get_member_wallet(
    member: MemberProfile,
    create_if_missing: bool = True,
) -> Wallet | None:

    try:
        return Wallet.objects.get(member=member)

    except Wallet.DoesNotExist:
        if not create_if_missing:
            return None

        return create_wallet(member=member)


def get_wallet_balance(wallet: Wallet) -> Decimal:
    return wallet.balance

def validate_sufficient_balance(
    wallet: Wallet,
    amount: Decimal,
) -> None:

    if amount <= Decimal("0.00"):
        raise ValidationError("Transaction amount must be greater than zero.")

    if wallet.balance < amount:
        logger.warning(
            "wallet.insufficient_balance wallet_id=%s member_id=%s "
            "balance=%s required=%s",
            wallet.pk,
            wallet.member_id,
            wallet.balance,
            amount,
        )
        raise ValidationError("Insufficient wallet balance.")

def create_ledger_entry(
    wallet: Wallet,
    entry_type: str,
    amount: Decimal,
    source_type: str,
    source_id: int,
    idempotency_key: str,
    description: str | None = None,
) -> LedgerEntry:

    if entry_type not in LedgerEntry.EntryType.values:
        raise ValidationError("Invalid ledger entry type.")

    if source_type not in LedgerEntry.SourceType.values:
        raise ValidationError("Invalid source type.")

    if not isinstance(amount, Decimal) or amount <= Decimal("0.00"):
        raise ValidationError("Amount must be a positive Decimal.")

    if not isinstance(source_id, int) or isinstance(source_id, bool) or source_id <= 0:
        raise ValidationError("Source ID must be a positive integer.")

    if not idempotency_key or len(idempotency_key) > 128:
        raise ValidationError("Invalid idempotency key.")

    if description is not None and not isinstance(description, str):
        raise ValidationError("Description must be a string.")

    return LedgerEntry.objects.create(
        wallet=wallet,
        entry_type=entry_type,
        amount=amount,
        balance_after=wallet.balance,
        source_type=source_type,
        source_id=source_id,
        idempotency_key=idempotency_key,
        description=description or "",
    )

@transaction.atomic
def process_wallet_transaction(
    wallet: Wallet,
    entry_type: str,
    amount: Decimal,
    source_type: str,
    source_id: int,
    idempotency_key: str,
    description: str | None = None,
    actor: User | None = None,
) -> LedgerEntry:

    # Validate transaction type.
    if entry_type not in LedgerEntry.EntryType.values:
        raise ValidationError("Invalid ledger entry type.")

    # Validate source type.
    if source_type not in LedgerEntry.SourceType.values:
        raise ValidationError("Invalid source type.")

    # Validate amount.
    if (
        not isinstance(amount, Decimal)
        or not amount.is_finite()
        or amount <= 0
    ):
        raise ValidationError("Amount must be a positive Decimal.")

    # Validate source ID.
    if (
        not isinstance(source_id, int)
        or isinstance(source_id, bool)
        or source_id <= 0
    ):
        raise ValidationError("Source ID must be a positive integer.")

    # Validate idempotency key.
    if (
        not isinstance(idempotency_key, str)
        or not idempotency_key.strip()
        or len(idempotency_key) > 128
    ):
        raise ValidationError("Invalid idempotency key.")

    # Validate description.
    if description is not None and not isinstance(description, str):
        raise ValidationError("Description must be a string.")

    # Lock wallet row.
    wallet = Wallet.objects.select_for_update().get(
        pk=wallet.pk,
    )

    # Check existing transaction.
    existing_entry = LedgerEntry.objects.filter(
        idempotency_key=idempotency_key,
    ).first()

    if existing_entry:

        same_transaction = (
            existing_entry.wallet_id == wallet.pk
            and existing_entry.entry_type == entry_type
            and existing_entry.amount == amount
            and existing_entry.source_type == source_type
            and existing_entry.source_id == source_id
            and existing_entry.description == (description or "")
            and existing_entry.created_by_id == (
                actor.pk if actor else None
            )
        )

        if not same_transaction:
            logger.warning(
                "wallet.tx_idempotency_conflict wallet_id=%s "
                "idempotency_key=%s source_type=%s source_id=%s",
                wallet.pk,
                idempotency_key,
                source_type,
                source_id,
            )
            raise ValidationError(
                "Idempotency key already exists with different transaction data."
            )

        logger.info(
            "wallet.tx_idempotency_hit wallet_id=%s entry_id=%s "
            "idempotency_key=%s",
            wallet.pk,
            existing_entry.pk,
            idempotency_key,
        )
        return existing_entry

    # Validate wallet status.
    if not wallet.is_active:
        logger.warning(
            "wallet.tx_rejected wallet_id=%s member_id=%s "
            "reason=wallet_inactive entry_type=%s amount=%s "
            "source_type=%s source_id=%s",
            wallet.pk,
            wallet.member_id,
            entry_type,
            amount,
            source_type,
            source_id,
        )
        raise ValidationError("Wallet is inactive.")

    # Calculate new balance.
    if entry_type == LedgerEntry.EntryType.DEBIT:

        validate_sufficient_balance(
            wallet=wallet,
            amount=amount,
        )

        new_balance = wallet.balance - amount

    else:
        new_balance = wallet.balance + amount

    # Create ledger entry with a nested transaction.
    try:
        with transaction.atomic():

            ledger_entry = LedgerEntry.objects.create(
                wallet=wallet,
                entry_type=entry_type,
                amount=amount,
                balance_after=new_balance,
                source_type=source_type,
                source_id=source_id,
                idempotency_key=idempotency_key,
                description=description or "",
                created_by=actor,
            )

    except IntegrityError:

        existing_entry = LedgerEntry.objects.filter(
            idempotency_key=idempotency_key,
        ).first()

        if existing_entry is None:
            raise

        same_transaction = (
            existing_entry.wallet_id == wallet.pk
            and existing_entry.entry_type == entry_type
            and existing_entry.amount == amount
            and existing_entry.source_type == source_type
            and existing_entry.source_id == source_id
            and existing_entry.description == (description or "")
            and existing_entry.created_by_id == (
                actor.pk if actor else None
            )
        )

        if not same_transaction:
            raise ValidationError(
                "Idempotency key already exists with different transaction data."
            )

        return existing_entry

    # Update wallet balance.
    wallet.balance = new_balance
    wallet.save(update_fields=["balance", "updated_at"])

    logger.info(
        "wallet.tx_completed entry_id=%s wallet_id=%s member_id=%s "
        "entry_type=%s amount=%s balance_after=%s source_type=%s "
        "source_id=%s actor_id=%s",
        ledger_entry.pk,
        wallet.pk,
        wallet.member_id,
        entry_type,
        amount,
        new_balance,
        source_type,
        source_id,
        getattr(actor, "pk", None),
    )

    return ledger_entry


def credit_wallet(
    wallet: Wallet,
    amount: Decimal,
    source_type: str,
    source_id: int,
    description: str | None = None,
    actor: User | None = None,
) -> LedgerEntry:

    #TODO : we have idempotency key in payment too , where should we create it?
    idempotency_key = f"{source_type}:{source_id}:CREDIT"

    return process_wallet_transaction(
        wallet=wallet,
        entry_type=LedgerEntry.EntryType.CREDIT,
        amount=amount,
        source_type=source_type,
        source_id=source_id,
        idempotency_key=idempotency_key,
        description=description,
        actor=actor,
    )


def debit_wallet(
    wallet: Wallet,
    amount: Decimal,
    source_type: str,
    source_id: int,
    description: str | None = None,
    actor: User | None = None,
) -> LedgerEntry:

    #TODO : we have idempotency key in payment too , where should we create it?
    idempotency_key = f"{source_type}:{source_id}:DEBIT"

    return process_wallet_transaction(
        wallet=wallet,
        entry_type=LedgerEntry.EntryType.DEBIT,
        amount=amount,
        source_type=source_type,
        source_id=source_id,
        idempotency_key=idempotency_key,
        description=description,
        actor=actor,
    )
#endregion

#region wallet topUp

@transaction.atomic
def create_topup_request(
    member: User,
    amount: Decimal,
) -> WalletTopUp:

    if not isinstance(amount, Decimal):
        raise ValidationError("Amount must be a Decimal.")

    if not amount.is_finite() or amount <= Decimal("0.00"):
        raise ValidationError("Amount must be greater than zero.")

    try:
        wallet = Wallet.objects.get(
            member__user=member,
        )
    except Wallet.DoesNotExist:
        raise ValidationError("Member wallet does not exist.")

    if not wallet.is_active:
        raise ValidationError("Wallet is not active.")

    wallet_top_up = WalletTopUp.objects.create(
        wallet=wallet,
        amount=amount,
        status=WalletTopUp.Status.PENDING,
    )

    logger.info(
        "wallet.topup_created topup_id=%s wallet_id=%s member_id=%s amount=%s",
        wallet_top_up.pk,
        wallet.pk,
        wallet.member_id,
        amount,
    )

    return wallet_top_up

@transaction.atomic
def complete_topup(
    wallet_top_up: WalletTopUp,
    payment: Payment,
    actor: User | None = None,
) -> WalletTopUp:

    # 1. Lock and retrieve the TopUp
    try:
        wallet_top_up = (
            WalletTopUp.objects
            .select_for_update()
            .get(pk=wallet_top_up.pk)
        )
    except WalletTopUp.DoesNotExist:
        raise ValidationError("Wallet top-up does not exist.")

    # 2. Prevent duplicate completion
    if wallet_top_up.status != WalletTopUp.Status.PENDING:
        raise ValidationError(
            "Only pending top-ups can be completed."
        )

    # 3. Lock and retrieve the Payment
    try:
        payment = (
            Payment.objects
            .select_for_update()
            .get(pk=payment.pk)
        )
    except Payment.DoesNotExist:
        raise ValidationError("Payment does not exist.")

    # 4. Verify Payment ownership
    if payment.wallet_top_up_id != wallet_top_up.pk:
        raise ValidationError(
            "Payment does not belong to this wallet top-up."
        )

    # 5. Verify Payment status
    if payment.status != Payment.Status.SUCCESS:
        raise ValidationError(
            "Payment has not been successfully completed."
        )

    if payment.paid_at is None:
        raise ValidationError(
            "Successful payment must have a paid_at timestamp."
        )

    # 6. Verify payment amount
    if payment.amount != wallet_top_up.amount:
        raise ValidationError(
            "Payment amount does not match wallet top-up amount."
        )

    # 7. Credit wallet through WalletService
    credit_wallet(
        wallet=wallet_top_up.wallet,
        amount=wallet_top_up.amount,
        source_type=LedgerEntry.SourceType.WALLET_TOP_UP,
        source_id=wallet_top_up.pk,
        description=f"Wallet top-up #{wallet_top_up.pk}",
        actor=actor,
    )

    # 8. Mark TopUp as successful
    wallet_top_up.status = WalletTopUp.Status.SUCCESS
    wallet_top_up.paid_at = payment.paid_at

    wallet_top_up.save(
        update_fields=["status", "paid_at"]
    )

    from Notification.services import notify_topup_completed
    notify_topup_completed(wallet_top_up=wallet_top_up)

    logger.info(
        "wallet.topup_completed topup_id=%s wallet_id=%s payment_id=%s "
        "amount=%s actor_id=%s",
        wallet_top_up.pk,
        wallet_top_up.wallet_id,
        payment.pk,
        wallet_top_up.amount,
        getattr(actor, "pk", None),
    )

    return wallet_top_up

@transaction.atomic
def cancel_topup(
    wallet_top_up: WalletTopUp,
    actor: User,
    reason: str | None = None,
) -> WalletTopUp:

    # 1. Lock and retrieve the TopUp
    try:
        wallet_top_up = (
            WalletTopUp.objects
            .select_for_update()
            .get(pk=wallet_top_up.pk)
        )
    except WalletTopUp.DoesNotExist:
        raise ValidationError("Wallet top-up does not exist.")

    # 2. Only pending top-ups can be cancelled
    if wallet_top_up.status != WalletTopUp.Status.PENDING:
        raise ValidationError(
            "Only pending top-ups can be cancelled."
        )

    # 3. Change TopUp status
    wallet_top_up.status = WalletTopUp.Status.CANCELLED

    wallet_top_up.save(
        update_fields=["status"]
    )

    clean_reason = " ".join(reason.split())[:120] if reason else "-"
    logger.warning(
        "wallet.topup_cancelled topup_id=%s wallet_id=%s amount=%s "
        "actor_id=%s reason=%r",
        wallet_top_up.pk,
        wallet_top_up.wallet_id,
        wallet_top_up.amount,
        getattr(actor, "pk", None),
        clean_reason,
    )

    return wallet_top_up

@transaction.atomic
def fail_topup(
    wallet_top_up: WalletTopUp,
) -> WalletTopUp:

    # 1. Lock and retrieve the TopUp
    try:
        wallet_top_up = (
            WalletTopUp.objects
            .select_for_update()
            .get(pk=wallet_top_up.pk)
        )
    except WalletTopUp.DoesNotExist:
        raise ValidationError("Wallet top-up does not exist.")

    # 2. Only pending top-ups can be failed
    if wallet_top_up.status != WalletTopUp.Status.PENDING:
        raise ValidationError(
            "Only pending top-ups can be failed."
        )

    # 3. Check expiration (24 hours)
    expiration_time = timezone.now() - timedelta(hours=24)

    if wallet_top_up.created_at > expiration_time:
        raise ValidationError(
            "Wallet top-up has not expired yet."
        )

    # 4. Prevent failure if a successful payment exists
    if wallet_top_up.payments.filter(
        status=Payment.Status.SUCCESS
    ).exists():
        raise ValidationError(
            "Cannot fail a top-up with a successful payment."
        )

    # 5. Mark TopUp as failed
    wallet_top_up.status = WalletTopUp.Status.FAILED

    wallet_top_up.save(
        update_fields=["status"]
    )

    from Notification.services import notify_topup_failed
    notify_topup_failed(wallet_top_up=wallet_top_up, expired=True)

    logger.warning(
        "wallet.topup_failed topup_id=%s wallet_id=%s amount=%s expired=True",
        wallet_top_up.pk,
        wallet_top_up.wallet_id,
        wallet_top_up.amount,
    )

    return wallet_top_up

@transaction.atomic
def fail_topup_immediately(
    wallet_top_up: WalletTopUp,
) -> WalletTopUp:

    wallet_top_up = (
        WalletTopUp.objects
        .select_for_update()
        .get(pk=wallet_top_up.pk)
    )

    if wallet_top_up.status != WalletTopUp.Status.PENDING:
        raise ValidationError(
            "Only pending top-ups can be failed."
        )

    if wallet_top_up.payments.filter(
        status=Payment.Status.SUCCESS
    ).exists():
        raise ValidationError(
            "Cannot fail a top-up with a successful payment."
        )

    if wallet_top_up.payments.filter(
        status=Payment.Status.PENDING
    ).exists():
        raise ValidationError(
            "Cannot fail a top-up with a pending payment."
        )

    wallet_top_up.status = WalletTopUp.Status.FAILED

    wallet_top_up.save(update_fields=["status"])

    from Notification.services import notify_topup_failed
    notify_topup_failed(wallet_top_up=wallet_top_up, expired=False)

    logger.warning(
        "wallet.topup_failed topup_id=%s wallet_id=%s amount=%s expired=False",
        wallet_top_up.pk,
        wallet_top_up.wallet_id,
        wallet_top_up.amount,
    )

    return wallet_top_up
#endregion





