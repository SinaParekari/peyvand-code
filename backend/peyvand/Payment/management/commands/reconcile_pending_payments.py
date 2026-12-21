from datetime import timedelta

from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from Payment.models import Payment
from Payment.services import reconcile_payment


class Command(BaseCommand):
    help = (
        "Reconcile pending online gateway payments that have remained "
        "unresolved for at least --hours."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--hours",
            type=float,
            default=24,
            help="Minimum age (in hours) of pending payments to reconcile (default: 24).",
        )
        parser.add_argument(
            "--batch-size",
            type=int,
            default=100,
            help="Maximum number of payments to check in a single run (default: 100).",
        )
        parser.add_argument(
            "--gateway",
            type=str,
            default=None,
            help="Optional payment provider name filter (e.g. ZIBAL).",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            default=False,
            help="List candidate pending payments without calling any gateway.",
        )
        parser.add_argument(
            "--include-non-numeric",
            action="store_true",
            default=False,
            help="Include ZIBAL payments with non-numeric/demo track IDs.",
        )

    def handle(self, *args, **options):
        hours = options["hours"]
        batch_size = options["batch_size"]
        gateway = (options["gateway"] or "").strip().upper() or None
        dry_run = options["dry_run"]
        include_non_numeric = options["include_non_numeric"]

        if hours < 0:
            raise CommandError("--hours cannot be negative.")
        if batch_size <= 0:
            raise CommandError("--batch-size must be a positive integer.")

        cutoff = timezone.now() - timedelta(hours=hours)

        queryset = (
            Payment.objects
            .filter(
                payment_method=Payment.PaymentMethod.ONLINE_MOCK_GATEWAY,
                status=Payment.Status.PENDING,
                created_at__lte=cutoff,
            )
            .exclude(provider_transaction_id__isnull=True)
            .exclude(provider_transaction_id="")
            .order_by("created_at", "pk")
        )

        if gateway:
            queryset = queryset.filter(provider__iexact=gateway)

        skipped_demo_count = 0
        if not include_non_numeric:
            demo_qs = queryset.filter(provider__iexact="ZIBAL").exclude(
                provider_transaction_id__regex=r"^\d+$"
            )
            skipped_demo_count = demo_qs.count()
            queryset = queryset.exclude(pk__in=demo_qs.values_list("pk", flat=True))

        payments = list(queryset[:batch_size])

        if skipped_demo_count:
            self.stdout.write(
                self.style.WARNING(
                    f"Skipped {skipped_demo_count} ZIBAL payment(s) with non-numeric/demo track IDs."
                )
            )

        if not payments:
            self.stdout.write(
                self.style.SUCCESS(
                    f"No pending online payments older than {hours} hour(s) found."
                )
            )
            return

        if dry_run:
            self.stdout.write(
                f"[DRY RUN] Would reconcile {len(payments)} pending payment(s):"
            )
            for payment in payments:
                target = (
                    f"order_id={payment.order_id}"
                    if payment.order_id
                    else f"topup_id={payment.wallet_top_up_id}"
                )
                self.stdout.write(
                    f"  - Payment #{payment.pk} | provider={payment.provider} | "
                    f"trackId={payment.provider_transaction_id} | amount={payment.amount} | "
                    f"{target} | created_at={payment.created_at.isoformat()}"
                )
            return

        counters = {
            "checked": 0,
            "succeeded": 0,
            "failed": 0,
            "uncertain": 0,
            "errors": 0,
        }

        for payment in payments:
            counters["checked"] += 1
            try:
                result = reconcile_payment(payment=payment, actor=None)
                updated_payment = result.get("payment") or payment
                message = result.get("message", "")

                if result.get("success"):
                    counters["succeeded"] += 1
                    self.stdout.write(
                        self.style.SUCCESS(
                            f"Payment #{payment.pk} ({payment.provider_transaction_id}): "
                            f"SUCCESS - {message}"
                        )
                    )
                elif updated_payment.status == Payment.Status.FAILED:
                    counters["failed"] += 1
                    self.stdout.write(
                        self.style.WARNING(
                            f"Payment #{payment.pk} ({payment.provider_transaction_id}): "
                            f"FAILED - {message}"
                        )
                    )
                else:
                    counters["uncertain"] += 1
                    self.stdout.write(
                        f"Payment #{payment.pk} ({payment.provider_transaction_id}): "
                        f"PENDING - {message}"
                    )

            except (ValidationError, RuntimeError) as exc:
                counters["errors"] += 1
                self.stderr.write(
                    self.style.ERROR(
                        f"Payment #{payment.pk} ({payment.provider_transaction_id}): "
                        f"ERROR - {exc}"
                    )
                )
            except Exception as exc:
                counters["errors"] += 1
                self.stderr.write(
                    self.style.ERROR(
                        f"Payment #{payment.pk} ({payment.provider_transaction_id}): "
                        f"UNEXPECTED ERROR - {type(exc).__name__}: {exc}"
                    )
                )

        self.stdout.write(
            self.style.SUCCESS(
                "Reconciliation complete: "
                f"checked={counters['checked']}, "
                f"succeeded={counters['succeeded']}, "
                f"failed={counters['failed']}, "
                f"uncertain={counters['uncertain']}, "
                f"errors={counters['errors']}."
            )
        )
