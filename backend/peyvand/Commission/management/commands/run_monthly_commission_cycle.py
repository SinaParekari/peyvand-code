from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

from Commission.models import MonthlyCommissionCycle
from Commission.services import (
    _validate_period_string,
    create_monthly_cycle,
    fail_cycle,
    finalize_cycle,
    generate_member_snapshots,
    prepare_cycle_data,
    retry_cycle,
    run_commission_calculation,
    start_cycle,
    validate_cycle,
)

User = get_user_model()


class Command(BaseCommand):
    help = (
        "Run or dry-run the monthly commission cycle workflow "
        "(start -> prepare -> snapshots -> calculate -> finalize)."
    )

    def add_arguments(self, parser):
        target_group = parser.add_mutually_exclusive_group(required=True)
        target_group.add_argument(
            "--month",
            type=str,
            help="Target period in YYYY-MM format (finds existing cycle or creates one).",
        )
        target_group.add_argument(
            "--cycle-id",
            type=int,
            help="ID of an existing MonthlyCommissionCycle.",
        )

        parser.add_argument(
            "--dry-run",
            action="store_true",
            default=False,
            help="Calculate and print results without saving entries or finalizing.",
        )
        parser.add_argument(
            "--retry",
            action="store_true",
            default=False,
            help="Allow retrying a FAILED cycle idempotently.",
        )
        parser.add_argument(
            "--retry-from-step",
            type=str,
            choices=["snapshots", "calculate", "finalize"],
            default=None,
            help="Step to resume from when retrying a FAILED cycle.",
        )
        parser.add_argument(
            "--post-to-wallet",
            action="store_true",
            default=False,
            help="Pay APPROVED commission entries to member wallets upon finalization.",
        )
        parser.add_argument(
            "--actor-id",
            type=str,
            default=None,
            help="Optional UUID of the active admin user executing this command.",
        )

    def _resolve_actor(self, actor_id: str | None):
        if actor_id:
            try:
                actor = User.objects.get(pk=actor_id, is_active=True)
            except (User.DoesNotExist, ValueError, ValidationError):
                raise CommandError(f"Active user with id '{actor_id}' not found.")
            return actor

        actor = (
            User.objects
            .filter(is_active=True, role=User.Role.SUPER_ADMIN)
            .order_by("date_joined", "pk")
            .first()
        )
        if actor is None:
            actor = (
                User.objects
                .filter(is_active=True, is_superuser=True)
                .order_by("date_joined", "pk")
                .first()
            )
        if actor is None:
            raise CommandError(
                "No active SUPER_ADMIN or superuser found. Provide --actor-id explicitly."
            )
        return actor

    def _resolve_cycle(self, month: str | None, cycle_id: int | None, actor, dry_run: bool):
        if cycle_id is not None:
            cycle = MonthlyCommissionCycle.objects.filter(pk=cycle_id).first()
            if cycle is None:
                raise CommandError(f"MonthlyCommissionCycle with id={cycle_id} not found.")
            return cycle

        try:
            period = _validate_period_string(month)
        except ValidationError as exc:
            raise CommandError(" ".join(str(m) for m in exc.messages))

        cycle = MonthlyCommissionCycle.objects.filter(period=period).first()
        if cycle is not None:
            return cycle

        if dry_run:
            return None

        try:
            cycle = create_monthly_cycle(period=period, created_by=actor)
        except ValidationError as exc:
            raise CommandError(" ".join(str(m) for m in exc.messages))

        self.stdout.write(
            self.style.SUCCESS(f"Created new PENDING cycle #{cycle.pk} for period {cycle.period}.")
        )
        return cycle

    def _print_calculation_summary(self, result: dict, *, dry_run: bool):
        prefix = "[DRY RUN] " if dry_run else ""
        self.stdout.write(
            f"{prefix}Cycle {result['period']} (#{result['cycle_id']}): "
            f"{result['total_results']} entries, total={result['total_amount']}"
        )
        for ctype, amount in result["by_type"].items():
            count = result["counts_by_type"].get(ctype, 0)
            self.stdout.write(f"  - {ctype}: {count} entry(s), amount={amount}")

    def handle(self, *args, **options):
        month = options["month"]
        cycle_id = options["cycle_id"]
        dry_run = options["dry_run"]
        allow_retry = options["retry"]
        retry_from_step = options["retry_from_step"]
        post_to_wallet = options["post_to_wallet"]
        actor = self._resolve_actor(options["actor_id"])

        cycle = self._resolve_cycle(month=month, cycle_id=cycle_id, actor=actor, dry_run=dry_run)

        if cycle is None and dry_run:
            self.stdout.write(
                self.style.WARNING(
                    f"[DRY RUN] No commission cycle exists yet for period '{month}'. "
                    "Nothing was created or modified."
                )
            )
            return

        if dry_run:
            try:
                context = prepare_cycle_data(cycle, capture_config=False)
                if not context.get("config_snapshot"):
                    raise CommandError(
                        f"Cycle {cycle.period} (#{cycle.pk}) has an empty config_snapshot. "
                        "Capture config or start the cycle before running dry-run calculations."
                    )
                result = run_commission_calculation(
                    cycle=cycle,
                    cycle_context=context,
                    dry_run=True,
                    actor=actor,
                )
            except ValidationError as exc:
                raise CommandError(" ".join(str(m) for m in exc.messages))

            self._print_calculation_summary(result, dry_run=True)
            return

        if cycle.status == MonthlyCommissionCycle.Status.COMPLETED:
            raise CommandError(
                f"Cycle {cycle.period} (#{cycle.pk}) is already COMPLETED."
            )

        if cycle.status == MonthlyCommissionCycle.Status.FAILED:
            if not allow_retry:
                raise CommandError(
                    f"Cycle {cycle.period} (#{cycle.pk}) is FAILED. "
                    "Re-run with --retry to resume idempotently."
                )
            try:
                validate_cycle(cycle, allow_retry=True)
                retry_result = retry_cycle(
                    cycle=cycle,
                    actor=actor,
                    retry_from_step=retry_from_step,
                )
                cycle = retry_result["cycle"]
                if retry_result["calculation_result"] is not None:
                    self._print_calculation_summary(
                        retry_result["calculation_result"],
                        dry_run=False,
                    )
                if cycle.status == MonthlyCommissionCycle.Status.PROCESSING:
                    cycle = finalize_cycle(
                        cycle=cycle,
                        actor=actor,
                        post_commissions_to_wallet=post_to_wallet,
                    )
            except ValidationError as exc:
                raise CommandError(" ".join(str(m) for m in exc.messages))
            except Exception as exc:
                try:
                    fail_cycle(
                        cycle=cycle,
                        error_code=type(exc).__name__,
                        error_message=str(exc),
                        actor=actor,
                    )
                except Exception:
                    pass
                raise CommandError(f"Cycle retry failed: {exc}")

            self.stdout.write(
                self.style.SUCCESS(
                    f"Cycle {cycle.period} (#{cycle.pk}) retried and finalized "
                    f"(status={cycle.status})."
                )
            )
            return

        try:
            if cycle.status == MonthlyCommissionCycle.Status.PENDING:
                cycle = start_cycle(cycle=cycle, actor=actor)

            context = prepare_cycle_data(cycle, capture_config=True)
            snapshots = generate_member_snapshots(cycle=cycle, cycle_context=context)
            calc_result = run_commission_calculation(
                cycle=cycle,
                cycle_context=context,
                dry_run=False,
                actor=actor,
            )
            cycle = finalize_cycle(
                cycle=cycle,
                actor=actor,
                post_commissions_to_wallet=post_to_wallet,
            )
        except Exception as exc:
            if cycle.status != MonthlyCommissionCycle.Status.COMPLETED:
                try:
                    fail_cycle(
                        cycle=cycle,
                        error_code=type(exc).__name__,
                        error_message=str(exc),
                        actor=actor,
                    )
                except Exception:
                    pass
            if isinstance(exc, ValidationError):
                raise CommandError(" ".join(str(m) for m in exc.messages))
            raise CommandError(f"Cycle execution failed: {exc}")

        self.stdout.write(f"Snapshots prepared: {len(snapshots)}")
        self._print_calculation_summary(calc_result, dry_run=False)
        self.stdout.write(
            self.style.SUCCESS(
                f"Cycle {cycle.period} (#{cycle.pk}) finalized successfully "
                f"(status={cycle.status}, post_to_wallet={post_to_wallet})."
            )
        )
