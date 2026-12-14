
from django.db import transaction, IntegrityError
from decimal import Decimal

from Member.models import MemberProfile
from django.core.exceptions import ValidationError
from .models import Wallet, LedgerEntry
from django.contrib.auth import get_user_model


User = get_user_model()


#region wallet services
def generate_idempotency_key(
    source_type: str,
    source_id: int,
    entry_type: str,
) -> str:

    return f"{source_type}:{source_id}:{entry_type}"

@transaction.atomic
def create_wallet(member: MemberProfile) -> Wallet:
    wallet, created = Wallet.objects.get_or_create(
        member=member,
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
            raise ValidationError(
                "Idempotency key already exists with different transaction data."
            )

        return existing_entry

    # Validate wallet status.
    if not wallet.is_active:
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

#TODO :
#region wallet topUp

#endregion





