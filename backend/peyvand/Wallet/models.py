
from decimal import Decimal
import uuid
from django.conf import settings


from django.core.validators import MinValueValidator, RegexValidator
from django.db import models
from django.db.models import Q


class Wallet(models.Model):
    member = models.OneToOneField(
        "Member.MemberProfile",
        on_delete=models.PROTECT,
        related_name="wallet",
    )

    balance = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[
            MinValueValidator(Decimal("0.00")),
        ],
    )

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(balance__gte=0),
                name="wallet_balance_non_negative",
            ),
        ]

    def __str__(self):
        return f"Wallet - {self.member}"

# TODO :
"""
### Wallet — Model Layer Rules

- Each MemberProfile must have exactly one Wallet.
- Use OneToOneField with `on_delete=PROTECT`.
- Balance represents the available and spendable wallet amount.
- Use DecimalField, never FloatField, for financial values.
- Balance must never be negative; enforce this with a database CheckConstraint.
- Use Decimal("0.00") as the default balance.
- Do not store Pending Balance or Total Balance in the Wallet model.
- Pending Balance must be calculated from eligible, paid, undelivered orders.
- Wallet.balance is a cached current balance; LedgerEntry is the financial audit history.
- Do not add redundant indexes or uniqueness constraints to the OneToOneField.

### Wallet — Service Layer Rules

- All balance changes must happen through the financial Service Layer.
- Every balance modification must create a corresponding LedgerEntry.
- Use `transaction.atomic()` for financial operations.
- Lock the Wallet row using `select_for_update()` before modifying its balance.
- Never trust balance values received from the frontend.
- Prevent duplicate financial operations using database-level idempotency constraints.
- Do not allow direct modification or deletion of finalized LedgerEntry records.
- Wallet deactivation must prevent new financial operations, according to the project's business rules.
- Reconcile Wallet balances against LedgerEntry history periodically.

### Order Delivery and Wallet Settlement

- For orders with `profit_settlement_method = WALLET`, retail profit becomes available only after successful delivery.
- On delivery, update the order status, credit the Wallet, and create the LedgerEntry within one atomic transaction.
- Ensure each order's retail profit is credited exactly once.
- Pending Balance includes eligible orders with statuses PAID, PROCESSING, and SHIPPED.
- DELIVERED orders must no longer contribute to Pending Balance once their profit has been credited.
- Cancelled and failed orders must not contribute to Pending Balance.
- Total Balance = Available Balance + Pending Balance.
"""

class WalletTopUp(models.Model):

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        SUCCESS = "SUCCESS", "Success"
        FAILED = "FAILED", "Failed"
        CANCELLED = "CANCELLED", "Cancelled"

    reference_code = models.UUIDField(
        default=uuid.uuid4,
        unique=True,
        editable=False,
    )

    wallet = models.ForeignKey(
        "Wallet",
        on_delete=models.PROTECT,
        related_name="topups",
    )

    amount = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        validators=[
            MinValueValidator(Decimal("0.01")),
        ],
    )

    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )

    created_at = models.DateTimeField(auto_now_add=True)

    paid_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    class Meta:
        ordering = ["-created_at"]

        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name="wallet_topup_amount_gt_zero",
            ),

            models.CheckConstraint(
                condition=(
                    Q(status="SUCCESS", paid_at__isnull=False)
                    | (
                        ~Q(status="SUCCESS")
                        & Q(paid_at__isnull=True)
                    )
                ),
                name="wallet_topup_paid_at_valid",
            ),
        ]

    def __str__(self):
        return f"TopUp {self.reference_code} - {self.amount}"

#TODO :
"""
### WalletTopUp — Model Layer Rules

- WalletTopUp represents a request to add funds to a member's wallet.
- Each WalletTopUp belongs to exactly one Wallet through a ForeignKey.
- A Wallet can have multiple WalletTopUp records.
- Use DecimalField for amounts, never FloatField.
- Amount must always be greater than zero.
- Use UUIDField with unique=True as the public reference code.
- Status choices: PENDING, SUCCESS, FAILED, CANCELLED.
- SUCCESS requires a non-null paid_at timestamp.
- Non-success statuses must have paid_at set to NULL.
- A WalletTopUp may have multiple Payment attempts.
- Payment attempts must be separate records in the Payment model.
- Do not store payment-attempt details directly in WalletTopUp.

### WalletTopUp — Service Layer Rules

- Creating a WalletTopUp must not modify Wallet.balance.
- Creating a Payment attempt must not modify Wallet.balance.
- A failed Payment attempt does not automatically make WalletTopUp FAILED if retries are still allowed.
- WalletTopUp becomes SUCCESS only after valid server-side payment verification.
- Never trust payment success information supplied directly by the frontend.
- Verify payment reference, amount, currency, and provider confirmation before crediting the wallet.
- A successful WalletTopUp must be credited exactly once.
- Use transaction.atomic() for payment confirmation and wallet settlement.
- Lock WalletTopUp and Wallet rows using select_for_update() where appropriate.
- Create the corresponding LedgerEntry in the same transaction as the wallet balance update.
- Use database-level idempotency constraints to prevent duplicate credits.
- A successful WalletTopUp must not be processed again.
- Do not modify or delete finalized financial records.

### Payment Retry Rules

- One WalletTopUp can have multiple Payment attempts.
- Each attempt must have its own unique identifier and payment reference.
- Only one Payment attempt may successfully settle a WalletTopUp.
- Once WalletTopUp is SUCCESS, further payment attempts must not credit the wallet.
- Terminal FAILED and CANCELLED requests must not accept new payment attempts unless an explicit retry/reopen workflow is implemented.
"""


class LedgerEntry(models.Model):

    class EntryType(models.TextChoices):
        CREDIT = "CREDIT", "Credit"
        DEBIT = "DEBIT", "Debit"

    class SourceType(models.TextChoices):
        ORDER_PAYMENT = "ORDER_PAYMENT", "Order Payment"
        ORDER_REFUND = "ORDER_REFUND", "Order Refund"
        RETAIL_PROFIT = "RETAIL_PROFIT", "Retail Profit"
        COMMISSION = "COMMISSION", "Commission"
        PAYOUT = "PAYOUT", "Payout"
        PAYOUT_REFUND = "PAYOUT_REFUND", "Payout Refund"
        WALLET_TOP_UP = "WALLET_TOP_UP", "Wallet Top Up"
        ADJUSTMENT = "ADJUSTMENT", "Adjustment"

    wallet = models.ForeignKey(
        "Wallet",
        on_delete=models.PROTECT,
        related_name="ledger_entries",
    )

    entry_type = models.CharField(
        max_length=10,
        choices=EntryType.choices,
    )

    amount = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        validators=[
            MinValueValidator(Decimal("0.01")),
        ],
    )

    balance_after = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        validators=[
            MinValueValidator(Decimal("0.00")),
        ],
    )

    source_type = models.CharField(
        max_length=20,
        choices=SourceType.choices,
    )

    source_id = models.PositiveBigIntegerField()

    idempotency_key = models.CharField(
        max_length=128,
        unique=True,
    )

    description = models.TextField(
        blank=True,
        default="",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name="ledger_amount_gt_zero",
            ),

            models.CheckConstraint(
                condition=Q(balance_after__gte=0),
                name="ledger_balance_after_non_negative",
            ),
        ]

        indexes = [
            models.Index(
                fields=["source_type", "source_id"],
                name="ledger_source_idx",
            ),
        ]

    def __str__(self):
        return (
            f"{self.entry_type} - "
            f"{self.amount} - Wallet {self.wallet_id}"
        )

#TODO :
"""
### LedgerEntry — Model Layer Rules

- LedgerEntry is the immutable financial history of a Wallet.
- Every Wallet balance modification must have a corresponding LedgerEntry.
- Entry types: CREDIT and DEBIT.
- Amount must always be positive; entry_type determines the direction.
- balance_after stores the Wallet balance immediately after the transaction.
- balance_after must never be negative.
- Use DecimalField for all monetary values.
- Use PROTECT for the Wallet foreign key.
- source_type identifies the financial event category.
- source_id identifies the source record.
- source_type and source_id form a polymorphic reference; they do not provide real database-level foreign-key integrity.
- Validate source existence, ownership, and consistency in the Service Layer.
- idempotency_key must be unique and stable for each financial event.
- Add an index on (source_type, source_id).
- LedgerEntry records are append-only.
- Never edit or delete finalized financial entries.
- Correct mistakes using new reversal or adjustment entries.
- Use database constraints for positive amounts and non-negative balance_after.

### LedgerEntry — Service Layer Rules

- All financial operations must use the centralized Wallet Service.
- Update Wallet.balance and create LedgerEntry within the same transaction.atomic() block.
- Lock Wallet rows using select_for_update() before calculating a new balance.
- Never trust balance or amount values supplied by the frontend.
- CREDIT increases the balance.
- DEBIT decreases the balance and must verify sufficient funds.
- Enforce idempotency using unique database constraints.
- Repeated requests with the same idempotency key must not create additional entries.
- A reused idempotency key with different transaction data must be rejected.
- Validate that each source record exists and belongs to the expected member and wallet.
- Commission entries must use their own CommissionEntry IDs as source IDs.
- Periodically reconcile Wallet.balance against LedgerEntry history.

### Financial Integrity

- Every successful Wallet balance modification must produce exactly one corresponding LedgerEntry.
- Never update Wallet.balance independently of LedgerEntry.
- Never use floating-point arithmetic for monetary calculations.
- Financial corrections must use reversal or adjustment transactions.
- Historical LedgerEntry records must remain unchanged.
- Concurrent financial requests must not produce duplicate credits or debits.
"""

iran_iban_validator = RegexValidator(
    regex=r"^IR\d{24}$",
    message="Enter a valid Iranian IBAN.",
)


class PayoutRequest(models.Model):

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"
        PAID = "PAID", "Paid"
        FAILED = "FAILED", "Failed"

    member = models.ForeignKey(
        "Member.MemberProfile",
        on_delete=models.PROTECT,
        related_name="payout_requests",
    )

    amount = models.DecimalField(
        max_digits=16,
        decimal_places=2,
        validators=[
            MinValueValidator(Decimal("0.01")),
        ],
    )

    iban = models.CharField(
        max_length=26,
        validators=[iran_iban_validator],
    )

    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )

    payment_tracking_code = models.CharField(
        max_length=100,
        null=True,
        blank=True,
    )

    rejection_reason = models.TextField(
        blank=True,
        default="",
    )

    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_payout_requests",
    )

    reviewed_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    paid_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name="payout_amount_gt_zero",
            ),

            # Reviewed states must have reviewer and review timestamp
            models.CheckConstraint(
                condition=(
                    Q(
                        status="PENDING",
                        reviewed_by__isnull=True,
                        reviewed_at__isnull=True,
                    )
                    | (
                        Q(
                            status__in=[
                                "APPROVED",
                                "REJECTED",
                                "PAID",
                                "FAILED",
                            ],
                            reviewed_by__isnull=False,
                            reviewed_at__isnull=False,
                        )
                    )
                ),
                name="payout_review_data_valid",
            ),

            # Only PAID requests can have payment confirmation data
            models.CheckConstraint(
                condition=(
                    Q(
                        status="PAID",
                        paid_at__isnull=False,
                    )
                    & Q(payment_tracking_code__isnull=False)
                    & ~Q(payment_tracking_code="")
                    |
                    Q(
                        status__in=[
                            "PENDING",
                            "APPROVED",
                            "REJECTED",
                            "FAILED",
                        ],
                        paid_at__isnull=True,
                        payment_tracking_code__isnull=True,
                    )
                ),
                name="payout_payment_data_valid",
            ),

            # Rejected requests must have a reason
            models.CheckConstraint(
                condition=(
                    ~Q(status="REJECTED")
                    | ~Q(rejection_reason="")
                ),
                name="payout_rejection_reason_required",
            ),
        ]

    def __str__(self):
        return f"Payout #{self.pk} - {self.amount}"

#TODO :
"""
### PayoutRequest — Model Layer Rules

- Each PayoutRequest belongs to one MemberProfile through a ForeignKey.
- Use DecimalField for payout amounts, never FloatField.
- Amount must be greater than zero.
- The minimum payout amount must be checked against the applicable MLMSystemConfig in the Service Layer.
- Snapshot the member's IBAN when the request is created.
- Normalize IBAN before storing it.
- Status choices: PENDING, APPROVED, REJECTED, PAID, FAILED.
- PENDING requests must not have review information.
- Reviewed requests must have reviewed_by and reviewed_at.
- PAID requests must have paid_at and payment_tracking_code.
- REJECTED requests must have a rejection reason.
- Keep payment and review timestamps consistent with the request status.
- Do not use the member's current IBAN when processing an existing payout request; always use the stored snapshot.

### PayoutRequest — Service Layer Rules

- All payout operations must be handled through the financial Service Layer.
- Use transaction.atomic() for every financial state transition.
- Lock the Wallet row with select_for_update() before checking or changing its balance.
- Check Wallet.is_active and sufficient available balance before accepting a request.
- Validate the minimum payout amount using the applicable configuration.
- Create the PayoutRequest before creating its LedgerEntry because LedgerEntry.source_id references the payout request.
- Deduct the requested amount immediately when the request is created.
- Record the deduction as DEBIT with source_type PAYOUT.
- A PENDING request already has its amount deducted; do not deduct it again during approval or payment.
- APPROVED only means that the payout has been authorized; it does not mean the bank transfer has completed.
- REJECTED requests must refund the reserved amount through a CREDIT LedgerEntry with source_type PAYOUT_REFUND.
- FAILED bank transfers must also trigger a controlled refund if the amount has not already been returned.
- Use separate idempotency keys for the initial deduction and refund.
- Prevent duplicate refunds and duplicate state transitions.
- Record the responsible operator and timestamps for review and payment actions.
- Never edit or delete finalized LedgerEntry records.
- Never allow members to approve, reject, or mark their own payout requests as paid.

### Payout State Transitions

- PENDING -> APPROVED
- PENDING -> REJECTED
- APPROVED -> PAID
- APPROVED -> FAILED

- REJECTED and PAID are terminal states.
- FAILED is terminal after its refund has been completed.
- Do not allow arbitrary status changes through generic model updates or API serializers.
- Every state transition must be validated in the Service Layer.

### Financial Integrity

- Wallet balance deduction and PAYOUT LedgerEntry creation must happen in the same database transaction.
- Refund and PAYOUT_REFUND LedgerEntry creation must happen in the same database transaction.
- A successful payout must never cause another wallet deduction.
- A failed or rejected payout must never be refunded more than once.
- Use database-level idempotency constraints to protect against retries and concurrent requests.
- Preserve the original payout amount and IBAN snapshot for historical auditing.
"""

