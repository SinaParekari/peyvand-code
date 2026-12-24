from decimal import Decimal
import logging
from uuid import uuid4
import requests
from typing import TypedDict, Any

from django.conf import settings
from django.core.exceptions import ValidationError, PermissionDenied
from django.db import transaction
from django.db.models import Sum

from .models import Payment
from Order.models import Order
from Wallet.models import WalletTopUp, Wallet, LedgerEntry
from CustomerContact.models import CustomerContact
from Wallet.services import complete_topup
from Payment.models import PayoutRequest
from Wallet.services import debit_wallet, credit_wallet
from History.services import record_order_status_history
from MLMConfig.models import MLMSystemConfig
from Member.models import MemberProfile

from django.contrib.auth import get_user_model
from django.utils import timezone
User = get_user_model()
logger = logging.getLogger(__name__)


def _clean_reason(reason: str | None) -> str:
    if not reason:
        return "-"
    return " ".join(str(reason).split())[:120]

ZIBAL_REQUEST_URL = "https://gateway.zibal.ir/v1/request"
ZIBAL_PAYMENT_URL = "https://gateway.zibal.ir/start/{track_id}"
ZIBAL_VERIFY_URL = "https://gateway.zibal.ir/v1/verify"

#region Payment services
class PaymentInitiationError(Exception):

    def __init__(
        self,
        message: str,
        payment: Payment,
        uncertain: bool = False,
    ):
        self.payment = payment
        self.uncertain = uncertain
        super().__init__(message)

class PaymentVerificationResult(TypedDict, total=False):
    success: bool
    already_verified: bool
    track_id: str
    amount: int | Decimal
    paid_at: str
    ref_number: str
    raw_response: dict[str, Any]



#TODO : wo need to create wallet topUP first ,

#TODO : idempotency_key = f"ORDER:{order.pk}:WALLET_PAYMENT"
@transaction.atomic
def create_payment_attempt(
    amount: Decimal,
    payment_method: str,
    gateway: str | None = None,
    order: Order | None = None,
    wallet_top_up: WalletTopUp | None = None,
    payer: User | CustomerContact | None = None,
    idempotency_key: str | None = None,
) -> Payment:

    # Validate parent
    if (order is None) == (wallet_top_up is None):
        raise ValidationError(
            "Payment must belong to exactly one Order or WalletTopUp."
        )

    # Validate amount
    if not isinstance(amount, Decimal):
        raise ValidationError("Amount must be a Decimal.")

    if not amount.is_finite() or amount <= 0:
        raise ValidationError("Amount must be greater than zero.")

    # Lock and validate parent
    if order is not None:
        try:
            order = Order.objects.select_for_update().get(pk=order.pk)
        except Order.DoesNotExist:
            raise ValidationError("Order does not exist.")

        if order.status != Order.Status.PENDING:
            raise ValidationError(
                "Payment can only be created for pending orders."
            )

        if order.payment_method == Order.PaymentMethod.WALLET:
            expected_payment_method = Payment.PaymentMethod.WALLET
            expected_amount = order.total_member_price
            expected_payer_type = Payment.PayerType.MEMBER

        elif order.payment_method == Order.PaymentMethod.PUBLIC_MOCK_LINK:
            expected_payment_method = Payment.PaymentMethod.ONLINE_MOCK_GATEWAY
            expected_amount = order.total_retail_price
            expected_payer_type = Payment.PayerType.CUSTOMER

        else:
            raise ValidationError("Unsupported order payment method.")

        if payment_method != expected_payment_method:
            raise ValidationError(
                "Payment method does not match the order payment method."
            )

        if amount != expected_amount:
            raise ValidationError(
                "Payment amount does not match the expected order amount."
            )

        if payer is not None:
            if expected_payer_type == Payment.PayerType.CUSTOMER:
                if not isinstance(payer, CustomerContact):
                    raise ValidationError(
                        "The payer must be a CustomerContact."
                    )

                if payer.pk != order.customer_id:
                    raise ValidationError(
                        "Payer does not belong to this order."
                    )

            else:
                if not isinstance(payer, User):
                    raise ValidationError(
                        "The payer must be a User."
                    )

                if payer.pk != order.member.user_id:
                    raise ValidationError(
                        "Payer does not own this order."
                    )

    else:
        try:
            wallet_top_up = (
                WalletTopUp.objects
                .select_for_update()
                .select_related("wallet")
                .get(pk=wallet_top_up.pk)
            )
        except WalletTopUp.DoesNotExist:
            raise ValidationError("Wallet top-up does not exist.")

        if wallet_top_up.status != WalletTopUp.Status.PENDING:
            raise ValidationError(
                "Payment can only be created for pending wallet top-ups."
            )

        expected_payment_method = Payment.PaymentMethod.ONLINE_MOCK_GATEWAY
        expected_amount = wallet_top_up.amount
        expected_payer_type = Payment.PayerType.MEMBER

        if payment_method != expected_payment_method:
            raise ValidationError(
                "Wallet top-ups must use online gateway payments."
            )

        if amount != expected_amount:
            raise ValidationError(
                "Payment amount does not match the wallet top-up amount."
            )

        if payer is not None:
            if not isinstance(payer, User):
                raise ValidationError("The payer must be a User.")

            if payer.pk != wallet_top_up.wallet.member.user_id:
                raise ValidationError(
                    "Payer does not own this wallet."
                )

    # Validate gateway
    if payment_method == Payment.PaymentMethod.WALLET:
        if gateway is not None:
            raise ValidationError(
                "Wallet payments must not specify a gateway."
            )
    else:
        if not gateway or not gateway.strip():
            raise ValidationError(
                "A gateway must be specified for online payments."
            )

    # Generate idempotency key
    if idempotency_key is None:
        idempotency_key = str(uuid4())

    # Handle existing idempotency key
    existing_payment = Payment.objects.filter(
        idempotency_key=idempotency_key
    ).first()

    if existing_payment is not None:
        same_parent = (
            existing_payment.order_id == (order.pk if order else None)
            and existing_payment.wallet_top_up_id
            == (wallet_top_up.pk if wallet_top_up else None)
        )

        if (
            same_parent
            and existing_payment.amount == amount
            and existing_payment.payment_method == payment_method
            and existing_payment.provider == gateway
        ):
            logger.info(
                "payment.idempotency_hit payment_id=%s idempotency_key=%s",
                existing_payment.pk,
                idempotency_key,
            )
            return existing_payment

        raise ValidationError(
            "This idempotency key has already been used."
        )

    # Create payment attempt
    payment = Payment.objects.create(
        order=order,
        wallet_top_up=wallet_top_up,
        amount=amount,
        payment_method=payment_method,
        payer_type=expected_payer_type,
        provider=gateway,
        idempotency_key=idempotency_key,
    )

    logger.info(
        "payment.attempt_created payment_id=%s order_id=%s topup_id=%s "
        "method=%s gateway=%s amount=%s",
        payment.pk,
        payment.order_id,
        payment.wallet_top_up_id,
        payment.payment_method,
        payment.provider or "-",
        payment.amount,
    )

    return payment

@transaction.atomic
def initiate_order_payment(
    order: Order,
    gateway: str,
    payer: CustomerContact | None = None,
    return_url: str | None = None,
) -> dict:

    # Validate order payment method
    if order.payment_method != Order.PaymentMethod.PUBLIC_MOCK_LINK:
        raise ValidationError(
            "This function only supports online gateway payments."
        )

    # Validate gateway
    if gateway.upper() != "ZIBAL":
        raise ValidationError("Unsupported payment gateway.")

    # Validate callback URL
    if not return_url:
        raise ValidationError("Callback URL is required.")

    # Validate order amount
    amount = order.total_retail_price

    if not isinstance(amount, Decimal) or amount <= 0:
        raise ValidationError("Invalid order payment amount.")

    if amount != amount.to_integral_value():
        raise ValidationError(
            "Zibal only accepts integer Rial amounts."
        )

    #TODO : some how we need figure that how to know which customer wants to pay

    # Validate payer
    if payer is not None and payer.pk != order.customer_id:
        raise ValidationError(
            "Payer does not belong to this order."
        )

    # Create payment attempt
    payment = create_payment_attempt(
        amount=amount,
        payment_method=Payment.PaymentMethod.ONLINE_MOCK_GATEWAY,
        gateway="ZIBAL",
        order=order,
        payer=payer,
    )

    # Prepare Zibal request
    payload = {
        "merchant": settings.ZIBAL_MERCHANT,
        "amount": int(amount),
        "callbackUrl": return_url,
        "orderId": str(order.pk),
        "description": f"Payment for order {order.order_number}",
    }

    # Add customer mobile if available
    if order.recipient_phone:
        payload["mobile"] = str(order.recipient_phone)

    # Send payment request
    try:
        response = requests.post(
            ZIBAL_REQUEST_URL,
            json=payload,
            timeout=15,
        )
        response.raise_for_status()
        result = response.json()

    except requests.RequestException as exc:
        logger.error(
            "payment.zibal_request_error payment_id=%s order_id=%s error_type=%s",
            payment.pk,
            order.pk,
            type(exc).__name__,
        )
        # The request may have reached Zibal.
        # Keep payment pending until its state can be reconciled.
        raise RuntimeError(
            "Could not communicate with Zibal. "
            "Payment state is uncertain."
        ) from exc

    except ValueError as exc:
        logger.error(
            "payment.zibal_request_error payment_id=%s order_id=%s error_type=InvalidJSON",
            payment.pk,
            order.pk,
        )
        raise RuntimeError(
            "Invalid response received from Zibal. "
            "Payment state is uncertain."
        ) from exc

    # Check Zibal response
    if result.get("result") != 100:
        logger.warning(
            "payment.zibal_request_rejected payment_id=%s order_id=%s result_code=%s",
            payment.pk,
            order.pk,
            result.get("result"),
        )
        #TODO : this save will not apply because this func is atomic, we need to mark fail the pay in view
        payment.status = Payment.Status.FAILED
        payment.save(update_fields=["status"])

        raise ValidationError(
            f"Zibal rejected payment request: "
            f"{result.get('message', 'Unknown error')}"
        )
    track_id = result.get("trackId")

    if not track_id:
        logger.error(
            "payment.zibal_missing_track_id payment_id=%s order_id=%s",
            payment.pk,
            order.pk,
        )
        raise RuntimeError(
            "Zibal response did not contain a trackId. "
            "Payment state is uncertain."
        )

    # Save Zibal transaction ID
    payment.provider_transaction_id = str(track_id)
    payment.save(update_fields=["provider_transaction_id"])

    logger.info(
        "payment.order_initiated payment_id=%s order_id=%s track_id=%s amount=%s",
        payment.pk,
        order.pk,
        track_id,
        amount,
    )

    # Return payment information
    return {
        "payment": payment,
        "payment_url": ZIBAL_PAYMENT_URL.format(
            track_id=track_id
        ),
        "track_id": track_id,
    }


def initiate_wallet_topup_payment(
    wallet_top_up: WalletTopUp,
    gateway: str,
    payer: User,
    return_url: str,
) -> dict:

    # Validate gateway
    if not isinstance(gateway, str) or gateway.strip().upper() != "ZIBAL":
        raise ValidationError("Unsupported payment gateway.")

    gateway = "ZIBAL"

    # Validate callback URL
    if not return_url:
        raise ValidationError("Callback URL is required.")

    # Validate top-up amount
    amount = wallet_top_up.amount

    if (
        not isinstance(amount, Decimal)
        or not amount.is_finite()
        or amount <= 0
    ):
        raise ValidationError("Invalid wallet top-up amount.")

    if amount != amount.to_integral_value():
        raise ValidationError(
            "Zibal only accepts integer Rial amounts."
        )

    # Validate payer
    if payer.pk != wallet_top_up.wallet.member.user_id:
        raise ValidationError(
            "Payer does not own this wallet top-up."
        )

    # Create payment attempt
    payment = create_payment_attempt(
        amount=amount,
        payment_method=Payment.PaymentMethod.ONLINE_MOCK_GATEWAY,
        gateway=gateway,
        wallet_top_up=wallet_top_up,
        payer=payer,
    )

    # Prepare Zibal request
    payload = {
        "merchant": settings.ZIBAL_MERCHANT,
        "amount": int(amount),
        "callbackUrl": return_url,
        "orderId": str(wallet_top_up.pk),
        "description": f"Wallet top-up #{wallet_top_up.pk}",
    }

    # Send payment request
    try:
        response = requests.post(
            ZIBAL_REQUEST_URL,
            json=payload,
            timeout=15,
        )

        response.raise_for_status()
        result = response.json()

    except (requests.RequestException, ValueError) as exc:
        logger.error(
            "payment.zibal_request_error payment_id=%s topup_id=%s error_type=%s",
            payment.pk,
            wallet_top_up.pk,
            type(exc).__name__,
        )
        raise PaymentInitiationError(
            message=(
                "Could not communicate with Zibal. "
                "Payment state is uncertain."
            ),
            payment=payment,
            uncertain=True,
        ) from exc

    # Validate response structure
    if not isinstance(result, dict):
        logger.error(
            "payment.zibal_request_error payment_id=%s topup_id=%s error_type=InvalidStructure",
            payment.pk,
            wallet_top_up.pk,
        )
        raise PaymentInitiationError(
            message="Invalid response received from Zibal.",
            payment=payment,
            uncertain=True,
        )

    # Check Zibal response
    if result.get("result") != 100:
        logger.warning(
            "payment.zibal_request_rejected payment_id=%s topup_id=%s result_code=%s",
            payment.pk,
            wallet_top_up.pk,
            result.get("result"),
        )
        raise PaymentInitiationError(
            message=(
                f"Zibal rejected payment request: "
                f"{result.get('message', 'Unknown error')}"
            ),
            payment=payment,
            uncertain=False,
        )

    # Extract track ID
    track_id = result.get("trackId")

    if not track_id:
        logger.error(
            "payment.zibal_missing_track_id payment_id=%s topup_id=%s",
            payment.pk,
            wallet_top_up.pk,
        )
        raise PaymentInitiationError(
            message="Zibal response did not contain a trackId.",
            payment=payment,
            uncertain=True,
        )

    # Save Zibal transaction ID
    payment.provider_transaction_id = str(track_id)

    payment.save(
        update_fields=["provider_transaction_id"]
    )

    logger.info(
        "payment.topup_initiated payment_id=%s topup_id=%s track_id=%s amount=%s",
        payment.pk,
        wallet_top_up.pk,
        track_id,
        amount,
    )

    # Return payment information
    return {
        "payment": payment,
        "payment_url": ZIBAL_PAYMENT_URL.format(
            track_id=track_id
        ),
        "track_id": track_id,
    }


def handle_payment_callback(
    gateway_name: str,
    payload: dict,
    signature: str | None = None,
) -> dict:

    # Validate gateway
    gateway_name = gateway_name.strip().upper()

    if gateway_name != "ZIBAL":
        raise ValidationError("Unsupported payment gateway.")

    # Extract callback data
    track_id = payload.get("trackId")

    if not track_id:
        logger.warning("payment.callback_rejected reason=missing_track_id gateway=%s", gateway_name)
        raise ValidationError("Missing Zibal trackId.")

    try:
        track_id = int(track_id)
    except (TypeError, ValueError):
        logger.warning("payment.callback_rejected reason=invalid_track_id gateway=%s", gateway_name)
        raise ValidationError("Invalid Zibal trackId.")

    # Find payment attempt
    try:
        payment = Payment.objects.get(
            provider="ZIBAL",
            provider_transaction_id=str(track_id),
        )
    except Payment.DoesNotExist:
        logger.warning("payment.callback_rejected reason=not_found track_id=%s", track_id)
        raise ValidationError("Payment attempt not found.")

    # Validate payment method
    if payment.payment_method != Payment.PaymentMethod.ONLINE_MOCK_GATEWAY:
        raise ValidationError("Invalid payment method for Zibal.")

    # Already settled
    if payment.status == Payment.Status.SUCCESS:
        logger.info(
            "payment.callback_already_processed payment_id=%s track_id=%s",
            payment.pk,
            track_id,
        )
        return {
            "success": True,
            "already_processed": True,
            "payment": payment,
        }

    # Only pending payments can be verified
    if payment.status != Payment.Status.PENDING:
        logger.warning(
            "payment.callback_rejected reason=not_pending payment_id=%s status=%s track_id=%s",
            payment.pk,
            payment.status,
            track_id,
        )
        raise ValidationError("Payment is not pending.")

    # Check callback claims
    callback_success = str(payload.get("success", ""))

    if callback_success not in ("1", "true", "True"):
        logger.warning(
            "payment.callback_not_successful payment_id=%s track_id=%s status_code=%s",
            payment.pk,
            track_id,
            payload.get("status", "-"),
        )
        return {
            "success": False,
            "payment": payment,
            "message": "Gateway callback does not indicate success.",
        }

    # Verify directly with Zibal
    verification_result = verify_payment(
        payment=payment,
        gateway_response=payload,
    )

    return {
        "success": verification_result["success"],
        "already_processed": verification_result.get(
            "already_verified", False
        ),
        "payment": payment,
        "verification_result": verification_result,
    }

def verify_payment(
    payment: Payment,
    gateway_response: dict | None = None,
) -> dict:

    # Validate payment provider
    if payment.provider != "ZIBAL":
        raise ValidationError("Unsupported payment provider.")

    # Validate payment method
    if payment.payment_method != Payment.PaymentMethod.ONLINE_MOCK_GATEWAY:
        raise ValidationError("Only online payments can be verified.")

    # Validate payment transaction ID
    if not payment.provider_transaction_id:
        raise ValidationError("Payment has no Zibal track ID.")

    # Check current payment status
    if payment.status == Payment.Status.SUCCESS:
        return {
            "success": True,
            "already_verified": True,
            "payment": payment,
        }

    if payment.status != Payment.Status.PENDING:
        raise ValidationError("Payment is not pending.")

    # Verify payment directly with Zibal
    try:
        track_id_int = int(payment.provider_transaction_id)
    except (TypeError, ValueError):
        raise ValidationError(
            f"Invalid Zibal track ID '{payment.provider_transaction_id}' (must be numeric)."
        )

    payload = {
        "merchant": settings.ZIBAL_MERCHANT,
        "trackId": track_id_int,
    }

    try:
        response = requests.post(
            ZIBAL_VERIFY_URL,
            json=payload,
            timeout=15,
        )
        response.raise_for_status()
        result = response.json()

    except requests.RequestException as exc:
        logger.error(
            "payment.zibal_verify_error payment_id=%s track_id=%s error_type=%s",
            payment.pk,
            payment.provider_transaction_id,
            type(exc).__name__,
        )
        raise RuntimeError(
            "Could not communicate with Zibal."
        ) from exc

    except ValueError as exc:
        logger.error(
            "payment.zibal_verify_error payment_id=%s track_id=%s error_type=InvalidJSON",
            payment.pk,
            payment.provider_transaction_id,
        )
        raise RuntimeError(
            "Invalid response received from Zibal."
        ) from exc

    # Handle Zibal response
    result_code = result.get("result")

    if result_code == 100:
        logger.info(
            "payment.verified payment_id=%s track_id=%s result_code=100 amount=%s",
            payment.pk,
            payment.provider_transaction_id,
            result.get("amount"),
        )
        return {
            "success": True,
            "already_verified": False,
            "track_id": payment.provider_transaction_id,
            "amount": result.get("amount"),
            "paid_at": result.get("paidAt"),
            "ref_number": result.get("refNumber"),
            "raw_response": result,
        }

    if result_code == 201:
        logger.warning(
            "payment.verify_already_verified payment_id=%s track_id=%s result_code=201",
            payment.pk,
            payment.provider_transaction_id,
        )
        return {
            "success": False,
            "already_verified": True,
            "track_id": payment.provider_transaction_id,
            "raw_response": result,
        }

    if result_code == 202:
        logger.warning(
            "payment.verify_failed payment_id=%s track_id=%s result_code=202",
            payment.pk,
            payment.provider_transaction_id,
        )
        return {
            "success": False,
            "already_verified": False,
            "track_id": payment.provider_transaction_id,
            "raw_response": result,
        }

    logger.warning(
        "payment.verify_rejected payment_id=%s track_id=%s result_code=%s",
        payment.pk,
        payment.provider_transaction_id,
        result_code,
    )
    raise ValidationError(
        f"Zibal verification failed: "
        f"{result.get('message', 'Unknown error')}"
    )

@transaction.atomic
def confirm_payment(
    payment: Payment,
    verification_result: PaymentVerificationResult,
    actor=None,
) -> Payment:

    # Lock payment
    try:
        payment = (
            Payment.objects
            .select_for_update()
            .get(pk=payment.pk)
        )
    except Payment.DoesNotExist:
        raise ValidationError("Payment does not exist.")

    # Handle already confirmed payment
    if payment.status == Payment.Status.SUCCESS:
        logger.info(
            "payment.confirm_skipped payment_id=%s reason=already_success",
            payment.pk,
        )
        return payment

    if payment.status != Payment.Status.PENDING:
        raise ValidationError(
            "Only pending payments can be confirmed."
        )

    # Validate gateway verification result
    if verification_result.get("success") is not True:
        raise ValidationError(
            "Payment has not been successfully verified."
        )

    if payment.payment_method != Payment.PaymentMethod.ONLINE_MOCK_GATEWAY:
        raise ValidationError(
            "Only verified online payments can be confirmed."
        )

    if payment.provider != "ZIBAL":
        raise ValidationError("Unsupported payment provider.")

    # Validate verified amount
    verified_amount = verification_result.get("amount")

    validate_payment_amount(
        payment=payment,
        verified_amount=verified_amount,
    )

    # Validate transaction reference
    track_id = verification_result.get("track_id")

    if (
        track_id is not None
        and str(track_id) != payment.provider_transaction_id
    ):
        raise ValidationError(
            "Gateway transaction reference does not match."
        )

    now = timezone.now()

    # Confirm Order payment
    if payment.order_id is not None:

        order = (
            Order.objects
            .select_for_update()
            .get(pk=payment.order_id)
        )

        if order.status != Order.Status.PENDING:
            raise ValidationError(
                "Order is not in pending status."
            )

        # This is a separate business validation.
        if payment.amount != order.total_retail_price:
            raise ValidationError(
                "Payment amount does not match order total."
            )

        order.status = Order.Status.PAID
        order.paid_at = now

        order.save(
            update_fields=[
                "status",
                "paid_at",
                "updated_at",
            ]
        )

        payment.status = Payment.Status.SUCCESS
        payment.paid_at = now

        payment.save(
            update_fields=["status", "paid_at"]
        )

        record_order_status_history(
            order=order,
            previous_status=Order.Status.PENDING,
            new_status=Order.Status.PAID,
            changed_by=actor,
            reason="Order paid successfully via Zibal gateway.",
            metadata={
                "payment_id": payment.pk,
                "track_id": payment.provider_transaction_id,
            },
        )

        from Notification.services import notify_order_paid
        notify_order_paid(order=order)

        logger.info(
            "payment.order_confirmed payment_id=%s order_id=%s track_id=%s "
            "amount=%s actor_id=%s",
            payment.pk,
            order.pk,
            payment.provider_transaction_id or "-",
            payment.amount,
            getattr(actor, "pk", None),
        )

    # Confirm WalletTopUp payment
    elif payment.wallet_top_up_id is not None:

        payment.status = Payment.Status.SUCCESS
        payment.paid_at = now

        payment.save(
            update_fields=["status", "paid_at"]
        )

        complete_topup(
            wallet_top_up=payment.wallet_top_up,
            payment=payment,
            actor=actor,
        )

        logger.info(
            "payment.topup_confirmed payment_id=%s topup_id=%s track_id=%s "
            "amount=%s actor_id=%s",
            payment.pk,
            payment.wallet_top_up_id,
            payment.provider_transaction_id or "-",
            payment.amount,
            getattr(actor, "pk", None),
        )

    else:
        raise ValidationError(
            "Payment must belong to an Order or WalletTopUp."
        )

    return payment


@transaction.atomic
def mark_payment_failed(
    payment: Payment,
    reason_code: str,
    reason_message: str | None = None,
    gateway_reference: str | None = None,
    actor: User | None = None,
) -> Payment:

    # Lock payment
    try:
        payment = (
            Payment.objects
            .select_for_update()
            .get(pk=payment.pk)
        )
    except Payment.DoesNotExist:
        raise ValidationError("Payment does not exist.")

    # Validate current status
    if payment.status == Payment.Status.FAILED:
        return payment

    if payment.status != Payment.Status.PENDING:
        raise ValidationError(
            "Only pending payments can be marked as failed."
        )

    # Validate failure reason
    if not isinstance(reason_code, str) or not reason_code.strip():
        raise ValidationError(
            "Failure reason code is required."
        )

    if reason_message is not None and not isinstance(
        reason_message, str
    ):
        raise ValidationError(
            "Failure reason message must be a string."
        )

    # Update payment
    payment.status = Payment.Status.FAILED
    payment.failure_reason_code = reason_code.strip()
    payment.failure_reason_message = (
        reason_message.strip()
        if reason_message
        else None
    )

    payment.save(
        update_fields=[
            "status",
            "failure_reason_code",
            "failure_reason_message",
        ]
    )

    from Notification.services import notify_payment_failed
    notify_payment_failed(payment=payment)

    logger.warning(
        "payment.marked_failed payment_id=%s order_id=%s topup_id=%s "
        "reason_code=%s reason_message=%r actor_id=%s",
        payment.pk,
        payment.order_id,
        payment.wallet_top_up_id,
        payment.failure_reason_code,
        _clean_reason(payment.failure_reason_message),
        getattr(actor, "pk", None),
    )

    return payment

def validate_payment_amount(
    payment: Payment,
    verified_amount: int | Decimal,
) -> bool:

    if isinstance(verified_amount, bool) or not isinstance(
        verified_amount, (int, Decimal)
    ):
        raise ValidationError("Invalid verified payment amount.")

    verified_amount = Decimal(verified_amount)

    if not verified_amount.is_finite() or verified_amount <= 0:
        raise ValidationError("Verified amount must be positive and finite.")

    if not payment.amount.is_finite() or payment.amount <= 0:
        raise ValidationError("Payment amount is invalid.")

    if verified_amount != payment.amount:
        raise ValidationError(
            "Verified amount does not match payment amount."
        )

    return True

def reconcile_payment(
    payment: Payment,
    actor=None,
) -> dict:

    # Get fresh payment data without locking
    try:
        payment = Payment.objects.get(pk=payment.pk)
    except Payment.DoesNotExist:
        raise ValidationError("Payment does not exist.")

    # Validate payment provider
    if payment.provider != "ZIBAL":
        raise ValidationError("Unsupported payment provider.")

    # Validate payment method
    if payment.payment_method != Payment.PaymentMethod.ONLINE_MOCK_GATEWAY:
        raise ValidationError(
            "Only online gateway payments can be reconciled."
        )

    # Handle already settled payments
    if payment.status == Payment.Status.SUCCESS:
        return {
            "success": True,
            "reconciled": False,
            "payment": payment,
            "message": "Payment is already successful.",
        }

    if payment.status == Payment.Status.FAILED:
        return {
            "success": False,
            "reconciled": False,
            "payment": payment,
            "message": "Payment is already failed.",
        }

    if payment.status != Payment.Status.PENDING:
        raise ValidationError("Invalid payment status.")

    if not payment.provider_transaction_id:
        raise ValidationError(
            "Payment has no Zibal track ID."
        )

    # Verify payment with Zibal (outside database transaction)
    verification_result = verify_payment(
        payment=payment,
    )

    # Handle successful verification
    if verification_result["success"]:

        payment = confirm_payment(
            payment=payment,
            verification_result=verification_result,
            actor=actor,
        )

        logger.info(
            "payment.reconcile_result payment_id=%s track_id=%s reconciled=True outcome=confirmed",
            payment.pk,
            payment.provider_transaction_id,
        )

        return {
            "success": True,
            "reconciled": True,
            "payment": payment,
            "message": "Payment successfully reconciled.",
        }

    # Handle already verified payment
    if verification_result.get("already_verified"):
        logger.warning(
            "payment.reconcile_result payment_id=%s track_id=%s reconciled=False outcome=already_verified",
            payment.pk,
            payment.provider_transaction_id,
        )

        return {
            "success": False,
            "reconciled": False,
            "payment": payment,
            "message": (
                "Payment was already verified by Zibal. "
                "Further inquiry is required."
            ),
        }

    # Handle definitive failed verification
    raw_response = verification_result.get("raw_response", {})
    result_code = raw_response.get("result")

    if result_code == 202:

        payment = mark_payment_failed(
            payment=payment,
            reason_code=str(result_code),
            reason_message=raw_response.get(
                "message",
                "Zibal verification failed.",
            ),
            actor=actor,
        )

        logger.warning(
            "payment.reconcile_result payment_id=%s track_id=%s reconciled=True outcome=failed",
            payment.pk,
            payment.provider_transaction_id,
        )

        return {
            "success": False,
            "reconciled": True,
            "payment": payment,
            "message": "Payment was marked as failed.",
        }

    # Unknown result: keep payment pending
    logger.warning(
        "payment.reconcile_result payment_id=%s track_id=%s reconciled=False outcome=uncertain result_code=%s",
        payment.pk,
        payment.provider_transaction_id,
        result_code,
    )
    return {
        "success": False,
        "reconciled": False,
        "payment": payment,
        "message": "Payment status remains uncertain.",
    }
#endregion

#region Payout service
ADMIN_ROLES = {
    User.Role.SUPER_ADMIN,
    User.Role.MANAGER,
    User.Role.OPERATOR,
}


def _require_admin(actor: User) -> None:
    if not actor or actor.role not in ADMIN_ROLES:
        raise PermissionDenied(
            "You are not allowed to manage payout requests."
        )


def _require_not_member_actor(
    payout_request: PayoutRequest,
    actor: User,
) -> None:
    if payout_request.member.user_id == actor.pk:
        raise PermissionDenied(
            "Members cannot manage their own payout requests."
        )


def _lock_payout_request(
    payout_request: PayoutRequest,
) -> PayoutRequest:
    return (
        PayoutRequest.objects
        .select_for_update()
        .select_related("member")
        .get(pk=payout_request.pk)
    )


def _lock_wallet(member: MemberProfile) -> Wallet:
    return Wallet.objects.select_for_update().get(member=member)


def _validate_pending_reservation(
    payout_request: PayoutRequest,
    wallet: Wallet,
) -> None:
    if payout_request.status != PayoutRequest.Status.PENDING:
        raise ValidationError(
            "Only pending payout requests can be processed."
        )

    pending_total = (
        PayoutRequest.objects
        .filter(
            member=payout_request.member,
            status=PayoutRequest.Status.PENDING,
        )
        .aggregate(total=Sum("amount"))["total"]
        or Decimal("0.00")
    )

    if wallet.reserved_balance != pending_total:
        raise ValidationError(
            "Wallet reserved balance does not match pending payout requests."
        )

    if wallet.reserved_balance < payout_request.amount:
        raise ValidationError(
            "The requested amount is not properly reserved."
        )

@transaction.atomic
def validate_payout_request(
    payout_request: PayoutRequest,
) -> None:

    payout_request = _lock_payout_request(payout_request)
    wallet = _lock_wallet(payout_request.member)

    _validate_pending_reservation(
        payout_request=payout_request,
        wallet=wallet,
    )

@transaction.atomic
def create_payout_request(
    member: MemberProfile,
    amount: Decimal,
    actor: User,
) -> PayoutRequest:

    if actor.pk != member.user_id:
        raise PermissionDenied(
            "You can only create payout requests for yourself."
        )

    if not isinstance(amount, Decimal) or not amount.is_finite():
        raise ValidationError("Invalid payout amount.")

    if amount <= 0:
        raise ValidationError(
            "Payout amount must be greater than zero."
        )

    member = (
        MemberProfile.objects
        .select_for_update()
        .get(pk=member.pk)
    )

    if not member.iban:
        raise ValidationError(
            "You must register an IBAN before requesting a payout."
        )

    iban = "".join(member.iban.split()).upper()

    config = MLMSystemConfig.objects.filter(
        is_active=True
    ).first()

    if config is None:
        raise ValidationError(
            "No active MLM configuration was found."
        )

    if amount < config.min_payout_amount:
        raise ValidationError(
            f"Minimum payout amount is {config.min_payout_amount}."
        )

    wallet = _lock_wallet(member)

    if not wallet.is_active:
        raise ValidationError("Your wallet is inactive.")

    available_balance = (
        wallet.balance - wallet.reserved_balance
    )

    if amount > available_balance:
        raise ValidationError(
            "Insufficient available wallet balance."
        )

    payout_request = PayoutRequest(
        member=member,
        amount=amount,
        iban=iban,
    )

    payout_request.full_clean()
    payout_request.save()

    wallet.reserved_balance += amount
    wallet.save(update_fields=[
        "reserved_balance",
        "updated_at",
    ])

    logger.info(
        "payout.requested payout_id=%s member_id=%s amount=%s actor_id=%s",
        payout_request.pk,
        member.pk,
        amount,
        getattr(actor, "pk", None),
    )

    return payout_request

@transaction.atomic
def approve_payout(
    payout_request: PayoutRequest,
    actor: User,
) -> PayoutRequest:

    _require_admin(actor)

    payout_request = _lock_payout_request(payout_request)

    _require_not_member_actor(payout_request, actor)

    wallet = _lock_wallet(payout_request.member)

    _validate_pending_reservation(
        payout_request=payout_request,
        wallet=wallet,
    )

    if not wallet.is_active:
        raise ValidationError("Wallet is inactive.")

    # Release this request's reservation.
    wallet.reserved_balance -= payout_request.amount
    wallet.save(update_fields=[
        "reserved_balance",
        "updated_at",
    ])

    # Perform the actual wallet deduction.
    debit_wallet(
        wallet=wallet,
        amount=payout_request.amount,
        source_type=LedgerEntry.SourceType.PAYOUT,
        source_id=payout_request.pk,
        description=f"Payout request #{payout_request.pk} approved.",
        actor=actor,
    )

    payout_request.status = PayoutRequest.Status.APPROVED
    payout_request.reviewed_by = actor
    payout_request.reviewed_at = timezone.now()

    payout_request.save(update_fields=[
        "status",
        "reviewed_by",
        "reviewed_at",
        "updated_at",
    ])

    from Notification.services import notify_payout_approved
    notify_payout_approved(payout_request=payout_request)

    logger.info(
        "payout.approved payout_id=%s member_id=%s amount=%s actor_id=%s",
        payout_request.pk,
        payout_request.member_id,
        payout_request.amount,
        getattr(actor, "pk", None),
    )

    return payout_request

@transaction.atomic
def reject_payout(
    payout_request: PayoutRequest,
    actor: User,
    reason: str,
) -> PayoutRequest:

    _require_admin(actor)

    reason = reason.strip()

    if not reason:
        raise ValidationError(
            "A rejection reason is required."
        )

    payout_request = _lock_payout_request(payout_request)

    _require_not_member_actor(payout_request, actor)

    wallet = _lock_wallet(payout_request.member)

    _validate_pending_reservation(
        payout_request=payout_request,
        wallet=wallet,
    )

    wallet.reserved_balance -= payout_request.amount
    wallet.save(update_fields=[
        "reserved_balance",
        "updated_at",
    ])

    payout_request.status = PayoutRequest.Status.REJECTED
    payout_request.rejection_reason = reason
    payout_request.reviewed_by = actor
    payout_request.reviewed_at = timezone.now()

    payout_request.save(update_fields=[
        "status",
        "rejection_reason",
        "reviewed_by",
        "reviewed_at",
        "updated_at",
    ])

    from Notification.services import notify_payout_rejected
    notify_payout_rejected(payout_request=payout_request, reason=reason)

    logger.warning(
        "payout.rejected payout_id=%s member_id=%s amount=%s actor_id=%s reason=%r",
        payout_request.pk,
        payout_request.member_id,
        payout_request.amount,
        getattr(actor, "pk", None),
        _clean_reason(reason),
    )

    return payout_request

@transaction.atomic
def mark_payout_as_paid(
    payout_request: PayoutRequest,
    actor: User,
    paid_at=None,
) -> PayoutRequest:

    _require_admin(actor)

    payout_request = _lock_payout_request(payout_request)

    _require_not_member_actor(payout_request, actor)

    if payout_request.status != PayoutRequest.Status.APPROVED:
        raise ValidationError(
            "Only approved payout requests can be marked as paid."
        )

    paid_at = paid_at or timezone.now()

    payout_request.status = PayoutRequest.Status.PAID
    payout_request.paid_at = paid_at

    payout_request.save(update_fields=[
        "status",
        "paid_at",
        "updated_at",
    ])

    from Notification.services import notify_payout_paid
    notify_payout_paid(payout_request=payout_request)

    logger.info(
        "payout.paid payout_id=%s member_id=%s amount=%s actor_id=%s",
        payout_request.pk,
        payout_request.member_id,
        payout_request.amount,
        getattr(actor, "pk", None),
    )

    return payout_request

@transaction.atomic
def mark_payout_as_failed(
    payout_request: PayoutRequest,
    actor: User,
    reason: str,
) -> PayoutRequest:

    _require_admin(actor)

    reason = reason.strip()

    if not reason:
        raise ValidationError(
            "A failure reason is required."
        )

    payout_request = _lock_payout_request(payout_request)

    _require_not_member_actor(payout_request, actor)

    if payout_request.status != PayoutRequest.Status.APPROVED:
        raise ValidationError(
            "Only approved payout requests can be marked as failed."
        )

    wallet = _lock_wallet(payout_request.member)

    credit_wallet(
        wallet=wallet,
        amount=payout_request.amount,
        source_type=LedgerEntry.SourceType.PAYOUT_REFUND,
        source_id=payout_request.pk,
        description=f"Payout request #{payout_request.pk} failed: {reason}",
        actor=actor,
    )

    payout_request.status = PayoutRequest.Status.FAILED
    payout_request.failed_reason = reason
    payout_request.failed_by = actor
    payout_request.failed_at = timezone.now()

    payout_request.save(update_fields=[
        "status",
        "failed_reason",
        "failed_by",
        "failed_at",
        "updated_at",
    ])

    from Notification.services import notify_payout_failed
    notify_payout_failed(payout_request=payout_request, reason=reason)

    logger.warning(
        "payout.failed payout_id=%s member_id=%s amount=%s actor_id=%s reason=%r",
        payout_request.pk,
        payout_request.member_id,
        payout_request.amount,
        getattr(actor, "pk", None),
        _clean_reason(reason),
    )

    return payout_request
#endregion