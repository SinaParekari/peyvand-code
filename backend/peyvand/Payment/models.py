from decimal import Decimal
import uuid
from django.conf import settings


from django.core.validators import MinValueValidator, RegexValidator
from django.db import models
from django.db.models import Q
# Create your models here.

class Payment(models.Model):

    class PaymentMethod(models.TextChoices):
        WALLET = "WALLET", "Wallet"
        ONLINE_MOCK_GATEWAY = (
            "ONLINE_MOCK_GATEWAY",
            "Online Mock Gateway",
        )

    class PayerType(models.TextChoices):
        MEMBER = "MEMBER", "Member"
        CUSTOMER = "CUSTOMER", "Customer"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        SUCCESS = "SUCCESS", "Success"
        FAILED = "FAILED", "Failed"
        CANCELLED = "CANCELLED", "Cancelled"

    order = models.ForeignKey(
        "Order.Order",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="payments",
    )

    wallet_top_up = models.ForeignKey(
        "Wallet.WalletTopUp",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="payments",
    )

    payment_method = models.CharField(
        max_length=30,
        choices=PaymentMethod.choices,
    )

    payer_type = models.CharField(
        max_length=10,
        choices=PayerType.choices,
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

    provider = models.CharField(
        max_length=100,
        null=True,
        blank=True,
    )

    provider_transaction_id = models.CharField(
        max_length=255,
        null=True,
        blank=True,
    )

    idempotency_key = models.CharField(
        max_length=255,
        unique=True,
    )

    paid_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    failure_reason_code = models.CharField(
        max_length=100,
        null=True,
        blank=True,
    )

    failure_reason_message = models.TextField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

        constraints = [
            # Amount must be positive
            models.CheckConstraint(
                condition=Q(amount__gt=0),
                name="payment_amount_gt_zero",
            ),

            # Exactly one parent must be assigned
            models.CheckConstraint(
                condition=(
                    Q(order__isnull=False, wallet_top_up__isnull=True)
                    | Q(order__isnull=True, wallet_top_up__isnull=False)
                ),
                name="payment_exactly_one_parent",
            ),

            # Only one successful payment per order
            models.UniqueConstraint(
                fields=["order"],
                condition=Q(
                    status="SUCCESS",
                    order__isnull=False,
                ),
                name="unique_successful_payment_per_order",
            ),

            # Only one successful payment per wallet top-up
            models.UniqueConstraint(
                fields=["wallet_top_up"],
                condition=Q(
                    status="SUCCESS",
                    wallet_top_up__isnull=False,
                ),
                name="unique_successful_payment_per_topup",
            ),

            # Provider transaction ID must be unique per provider
            models.UniqueConstraint(
                fields=["provider", "provider_transaction_id"],
                condition=(
                    Q(provider_transaction_id__isnull=False)
                    & ~Q(provider_transaction_id="")
                ),
                name="unique_provider_transaction",
            ),

            # paid_at is required only for successful payments
            models.CheckConstraint(
                condition=(
                    Q(status="SUCCESS", paid_at__isnull=False)
                    | (
                        ~Q(status="SUCCESS")
                        & Q(paid_at__isnull=True)
                    )
                ),
                name="payment_paid_at_valid",
            ),

            # Wallet payments are made by members
            models.CheckConstraint(
                condition=(
                    ~Q(payment_method="WALLET")
                    | Q(payer_type="MEMBER")
                ),
                name="wallet_payment_member_only",
            ),

            # Order and top-up payment rules
            models.CheckConstraint(
                condition=(
                    (
                        Q(
                            order__isnull=False,
                            wallet_top_up__isnull=True,
                            payment_method="WALLET",
                            payer_type="MEMBER",
                        )
                    )
                    |
                    (
                        Q(
                            order__isnull=False,
                            wallet_top_up__isnull=True,
                            payment_method="ONLINE_MOCK_GATEWAY",
                            payer_type="CUSTOMER",
                        )
                    )
                    |
                    (
                        Q(
                            order__isnull=True,
                            wallet_top_up__isnull=False,
                            payment_method="ONLINE_MOCK_GATEWAY",
                            payer_type="MEMBER",
                        )
                    )
                ),
                name="payment_parent_method_payer_valid",
            ),
        ]

    def __str__(self):
        return f"Payment #{self.pk} - {self.amount} - {self.status}"

#TODO :
"""
### Payment — Model Layer Rules

- Payment represents an individual payment attempt, not the overall payment state of an Order or WalletTopUp.
- Each Order or WalletTopUp may have multiple Payment attempts.
- Every Payment must belong to exactly one parent: Order XOR WalletTopUp.
- Use ForeignKey with PROTECT for both parent relationships.
- Payment amount must always be positive.
- Use DecimalField, never FloatField, for financial values.
- Payment methods: WALLET and ONLINE_MOCK_GATEWAY.
- Payer types: MEMBER and CUSTOMER.
- WALLET payments must be made by MEMBER.
- Order payments using WALLET must have payer_type MEMBER.
- Order payments using ONLINE_MOCK_GATEWAY must have payer_type CUSTOMER.
- WalletTopUp payments must use ONLINE_MOCK_GATEWAY and payer_type MEMBER.
- Only one SUCCESS Payment is allowed per Order.
- Only one SUCCESS Payment is allowed per WalletTopUp.
- Use conditional UniqueConstraints to enforce successful-payment uniqueness.
- provider_transaction_id must be unique per provider when populated.
- idempotency_key must be unique.
- SUCCESS payments must have paid_at.
- Non-successful payments must have paid_at set to NULL.
- Payment records are historical financial records; do not casually edit or delete finalized records.

### Payment — Service Layer Rules

- Create a separate Payment record for each payment attempt.
- Never trust payment amounts or payment status supplied by the frontend.
- Calculate the expected amount from the related Order or WalletTopUp.
- WALLET order payments must use Order.total_member_price.
- ONLINE_MOCK_GATEWAY order payments must use Order.total_retail_price.
- WalletTopUp payments must use WalletTopUp.amount.
- Validate the parent record's current state before creating a payment attempt.
- Do not create new attempts for already settled Orders or successful WalletTopUps.
- Verify online payments server-side before marking them SUCCESS.
- Validate provider identity, transaction reference, amount, and currency.
- Use transaction.atomic() for successful payment settlement.
- Lock the Payment and its parent record using select_for_update() where appropriate.
- Update Payment and its parent record in the same transaction.
- Wallet payments must deduct Wallet.balance and create a DEBIT LedgerEntry in the same transaction.
- WalletTopUp payments must credit Wallet.balance and create a CREDIT LedgerEntry in the same transaction.
- A successful payment must never settle its parent more than once.
- Use idempotency keys and database constraints to protect against retries and concurrent callbacks.
- Handle duplicate provider callbacks safely.
- Never allow generic API updates to change a Payment to SUCCESS.
- Keep payment-attempt history even when an attempt fails or is cancelled.

### Financial Integrity

- Payment records attempts; Order and WalletTopUp represent the business-level settlement state.
- LedgerEntry records actual wallet balance changes.
- A successful online order payment does not directly create a wallet credit unless a separate business rule requires it.
- A successful WalletTopUp must produce exactly one wallet credit.
- A successful wallet order payment must produce exactly one wallet debit.
- Payment amount consistency with the parent record must be checked in the Service Layer.
- Do not rely on conditional uniqueness alone for concurrency control.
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

    failed_reason = models.TextField(
        blank=True,
        default="",
    )

    failed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="failed_payout_requests",
    )

    failed_at = models.DateTimeField(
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

            models.CheckConstraint(
                condition=(
                        Q(
                            status="FAILED",
                            failed_by__isnull=False,
                            failed_at__isnull=False,
                        )
                        | Q(
                    status__in=[
                        "PENDING",
                        "APPROVED",
                        "REJECTED",
                        "PAID",
                    ],
                    failed_by__isnull=True,
                    failed_at__isnull=True,
                    failed_reason="",
                )
                ),
                name="payout_failure_data_valid",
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