import io
import logging
import re
from datetime import timedelta

from django import forms
from django.contrib import admin
from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.management import call_command
from django.core.management.base import CommandError
from django.shortcuts import render
from django.utils import timezone

from Commission.models import MonthlyCommissionCycle
from Payment.models import Payment
from .admin_i18n import tr, tr_lazy

logger = logging.getLogger("peyvand.admin_tools")
User = get_user_model()

ANSI_ESCAPE_RE = re.compile(r"\x1b\[[0-9;]*m")
PERIOD_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def can_access_admin_tools(request) -> bool:
    user = getattr(request, "user", None)
    if not user or not user.is_authenticated or not user.is_active:
        return False
    return bool(user.is_superuser or getattr(user, "role", None) == User.Role.SUPER_ADMIN)


def _strip_ansi(text: str) -> str:
    return ANSI_ESCAPE_RE.sub("", text or "")


def _format_cmd_preview(command_name: str, kwargs: dict) -> str:
    parts = ["python manage.py", command_name]
    for key, value in kwargs.items():
        if key == "no_color":
            continue
        flag = f"--{key.replace('_', '-')}"
        if isinstance(value, bool):
            if value:
                parts.append(flag)
        elif value is not None and value != "":
            parts.append(f"{flag} {value}")
    return " ".join(parts)


class RunMonthlyCycleForm(forms.Form):
    month = forms.CharField(
        required=False,
        max_length=7,
        label=tr_lazy("ماه دوره (YYYY-MM)", "Target Month (YYYY-MM)"),
        help_text=tr_lazy(
            "مثال: 2026-10 (یا یکی از دوره‌های موجود را از فهرست پایین انتخاب کنید).",
            "Example: 2026-10 (or select an existing cycle below).",
        ),
        widget=forms.TextInput(attrs={"placeholder": "2026-10", "dir": "ltr"}),
    )
    cycle = forms.ModelChoiceField(
        required=False,
        queryset=MonthlyCommissionCycle.objects.order_by("-period", "-pk"),
        label=tr_lazy("دوره موجود", "Existing Cycle"),
        empty_label=tr_lazy("— انتخاب دوره موجود (اختیاری) —", "— Select existing cycle (optional) —"),
    )
    dry_run = forms.BooleanField(
        required=False,
        initial=True,
        label=tr_lazy("اجرای آزمایشی (Dry Run)", "Dry Run (no DB changes)"),
    )
    retry = forms.BooleanField(
        required=False,
        initial=False,
        label=tr_lazy("اجرای مجدد دوره ناموفق (--retry)", "Retry FAILED cycle (--retry)"),
    )
    retry_from_step = forms.ChoiceField(
        required=False,
        choices=[
            ("", tr_lazy("— پیش‌فرض (snapshots) —", "— Default (snapshots) —")),
            ("snapshots", "snapshots"),
            ("calculate", "calculate"),
            ("finalize", "finalize"),
        ],
        label=tr_lazy("شروع Retry از مرحله", "Retry from step"),
    )
    post_to_wallet = forms.BooleanField(
        required=False,
        initial=False,
        label=tr_lazy(
            "واریز پورسانت‌های تایید‌شده به کیف پول اعضا (--post-to-wallet)",
            "Credit APPROVED commissions to wallets (--post-to-wallet)",
        ),
    )

    def clean_month(self):
        value = (self.cleaned_data.get("month") or "").strip()
        if value and not PERIOD_RE.match(value):
            raise ValidationError(
                tr("فرمت ماه باید YYYY-MM باشد (مثال: 2026-10).", "Month must use YYYY-MM format (e.g. 2026-10).")
            )
        return value

    def clean(self):
        cleaned = super().clean()
        month = cleaned.get("month")
        cycle = cleaned.get("cycle")
        retry = cleaned.get("retry")
        retry_from_step = cleaned.get("retry_from_step")

        if bool(month) == bool(cycle):
            raise ValidationError(
                tr(
                    "دقیقاً یکی از فیلدهای «ماه دوره» یا «دوره موجود» باید پر شود.",
                    "Provide exactly one of Target Month or Existing Cycle.",
                )
            )
        if retry_from_step and not retry:
            raise ValidationError(
                tr(
                    "برای انتخاب «شروع Retry از مرحله»، گزینه Retry را فعال کنید.",
                    "Enable Retry when selecting a retry step.",
                )
            )
        return cleaned


class ReconcilePaymentsForm(forms.Form):
    hours = forms.FloatField(
        required=True,
        min_value=0,
        initial=24,
        label=tr_lazy("حداقل سن پرداخت معلق (ساعت)", "Minimum pending age (hours)"),
        widget=forms.NumberInput(attrs={"step": "0.5", "dir": "ltr"}),
    )
    batch_size = forms.IntegerField(
        required=True,
        min_value=1,
        max_value=500,
        initial=50,
        label=tr_lazy("حداکثر تعداد بررسی در هر اجرا", "Batch size (max 500)"),
        widget=forms.NumberInput(attrs={"dir": "ltr"}),
    )
    gateway = forms.CharField(
        required=False,
        max_length=32,
        initial="ZIBAL",
        label=tr_lazy("درگاه پرداخت (اختیاری)", "Gateway filter (optional)"),
        widget=forms.TextInput(attrs={"placeholder": "ZIBAL", "dir": "ltr"}),
    )
    dry_run = forms.BooleanField(
        required=False,
        initial=True,
        label=tr_lazy("اجرای آزمایشی بدون تماس با درگاه (Dry Run)", "Dry Run (list only, no gateway call)"),
    )
    include_non_numeric = forms.BooleanField(
        required=False,
        initial=False,
        label=tr_lazy(
            "شامل شناسه‌های غیرعددی/دموی زیبال",
            "Include non-numeric/demo ZIBAL track IDs",
        ),
    )

    def clean_gateway(self):
        return (self.cleaned_data.get("gateway") or "").strip().upper()


def _execute_command(command_name: str, kwargs: dict, actor) -> dict:
    stdout = io.StringIO()
    stderr = io.StringIO()
    cmd_kwargs = {**kwargs, "no_color": True}
    preview = _format_cmd_preview(command_name, kwargs)
    ok = False

    try:
        call_command(command_name, stdout=stdout, stderr=stderr, **cmd_kwargs)
        ok = True
        logger.info(
            "admin_tool.executed command=%s actor_id=%s preview=%r",
            command_name,
            getattr(actor, "pk", None),
            preview,
        )
    except (CommandError, ValidationError) as exc:
        err_msg = " ".join(str(m) for m in exc.messages) if isinstance(exc, ValidationError) else str(exc)
        stderr.write(f"{err_msg}\n")
        logger.warning(
            "admin_tool.failed command=%s actor_id=%s error_type=%s error=%r",
            command_name,
            getattr(actor, "pk", None),
            type(exc).__name__,
            err_msg[:200],
        )
    except Exception as exc:
        stderr.write(f"{type(exc).__name__}: {exc}\n")
        logger.exception(
            "admin_tool.error command=%s actor_id=%s",
            command_name,
            getattr(actor, "pk", None),
        )

    return {
        "command": command_name,
        "preview": preview,
        "ok": ok,
        "stdout": _strip_ansi(stdout.getvalue()).strip(),
        "stderr": _strip_ansi(stderr.getvalue()).strip(),
    }


def _tools_labels() -> dict:
    return {
        "page_title": tr("ابزارهای عملیاتی", "Operational Tools"),
        "page_subtitle": tr(
            "اجرای امن دستورات مدیریتی سیستم (مخصوص مدیر ارشد).",
            "Run Django management commands safely from the admin panel (SUPER_ADMIN only).",
        ),
        "latest_cycle": tr("آخرین دوره پورسانت", "Latest Commission Cycle"),
        "none": tr("ثبت نشده", "None"),
        "pending_payments_24h": tr("پرداخت‌های آنلاین معلق (+24 ساعت)", "Pending Online Payments (24h+)"),
        "pending_cycles": tr("دوره‌های باز یا ناموفق", "Open / Failed Cycles"),
        "cycle_card_title": tr("اجرای دوره ماهانه پورسانت", "Run Monthly Commission Cycle"),
        "cycle_card_desc": tr(
            "معادل دستور run_monthly_commission_cycle — ابتدا با Dry Run بررسی کنید.",
            "Runs run_monthly_commission_cycle — test with Dry Run first.",
        ),
        "reconcile_card_title": tr("مغایرت‌گیری پرداخت‌های معلق", "Reconcile Pending Payments"),
        "reconcile_card_desc": tr(
            "معادل دستور reconcile_pending_payments — استعلام وضعیت از درگاه زیبال.",
            "Runs reconcile_pending_payments — checks unresolved payments with Zibal.",
        ),
        "run_cycle_btn": tr("اجرای محاسبه دوره", "Run Cycle Command"),
        "run_reconcile_btn": tr("اجرای مغایرت‌گیری", "Run Reconcile Command"),
        "output_title_ok": tr("نتیجه اجرا (موفق)", "Execution Result (Success)"),
        "output_title_err": tr("نتیجه اجرا (خطا)", "Execution Result (Error)"),
        "no_output": tr("(خروجی متنی ثبت نشد)", "(No output returned)"),
        "wallet_confirm": tr(
            "هشدار: گزینه واریز به کیف پول فعال است و Dry Run خاموش است. آیا از اجرای واقعی مطمئن هستید؟",
            "Warning: post_to_wallet is enabled and Dry Run is OFF. Are you sure you want to run this for real?",
        ),
        "recent_cycles_title": tr("آخرین دوره‌های پورسانت", "Recent Commission Cycles"),
        "period": tr("دوره", "Period"),
        "status": tr("وضعیت", "Status"),
        "started_at": tr("شروع", "Started"),
        "completed_at": tr("تکمیل", "Completed"),
        "view_cycles": tr("مشاهده همه", "View all"),
    }


def _admin_tools_view(request):
    if not can_access_admin_tools(request):
        raise PermissionDenied(
            tr(
                "دسترسی به این بخش فقط برای مدیر ارشد (SUPER_ADMIN) مجاز است.",
                "Access to operational tools is restricted to SUPER_ADMIN users.",
            )
        )

    cycle_form = RunMonthlyCycleForm()
    reconcile_form = ReconcilePaymentsForm()
    command_result = None

    if request.method == "POST":
        command_type = request.POST.get("command")

        if command_type == "commission_cycle":
            cycle_form = RunMonthlyCycleForm(request.POST)
            if cycle_form.is_valid():
                cd = cycle_form.cleaned_data
                cmd_kwargs = {
                    "actor_id": str(request.user.pk),
                    "dry_run": cd["dry_run"],
                    "retry": cd["retry"],
                    "post_to_wallet": cd["post_to_wallet"],
                }
                if cd.get("cycle"):
                    cmd_kwargs["cycle_id"] = cd["cycle"].pk
                else:
                    cmd_kwargs["month"] = cd["month"]
                if cd.get("retry_from_step"):
                    cmd_kwargs["retry_from_step"] = cd["retry_from_step"]

                command_result = _execute_command(
                    "run_monthly_commission_cycle",
                    cmd_kwargs,
                    actor=request.user,
                )

        elif command_type == "reconcile_payments":
            reconcile_form = ReconcilePaymentsForm(request.POST)
            if reconcile_form.is_valid():
                cd = reconcile_form.cleaned_data
                cmd_kwargs = {
                    "hours": cd["hours"],
                    "batch_size": cd["batch_size"],
                    "dry_run": cd["dry_run"],
                    "include_non_numeric": cd["include_non_numeric"],
                }
                if cd.get("gateway"):
                    cmd_kwargs["gateway"] = cd["gateway"]

                command_result = _execute_command(
                    "reconcile_pending_payments",
                    cmd_kwargs,
                    actor=request.user,
                )

    cutoff_24h = timezone.now() - timedelta(hours=24)
    recent_cycles = list(MonthlyCommissionCycle.objects.order_by("-period", "-pk")[:6])
    latest_cycle = recent_cycles[0] if recent_cycles else None
    pending_payments_24h = (
        Payment.objects
        .filter(
            payment_method=Payment.PaymentMethod.ONLINE_MOCK_GATEWAY,
            status=Payment.Status.PENDING,
            created_at__lte=cutoff_24h,
        )
        .exclude(provider_transaction_id__isnull=True)
        .exclude(provider_transaction_id="")
        .count()
    )
    open_cycles_count = MonthlyCommissionCycle.objects.filter(
        status__in=[
            MonthlyCommissionCycle.Status.PENDING,
            MonthlyCommissionCycle.Status.PROCESSING,
            MonthlyCommissionCycle.Status.FAILED,
        ]
    ).count()

    labels = _tools_labels()
    context = {
        **admin.site.each_context(request),
        "title": labels["page_title"],
        "labels": labels,
        "cycle_form": cycle_form,
        "reconcile_form": reconcile_form,
        "command_result": command_result,
        "latest_cycle": latest_cycle,
        "pending_payments_24h": pending_payments_24h,
        "open_cycles_count": open_cycles_count,
        "recent_cycles": recent_cycles,
    }
    return render(request, "admin/tools.html", context)


admin_tools_view = admin.site.admin_view(_admin_tools_view)
