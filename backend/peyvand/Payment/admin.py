
from django import forms
from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from import_export import resources
from import_export.admin import ExportMixin
from unfold.admin import ModelAdmin
from unfold.contrib.filters.admin import RangeDateTimeFilter
from unfold.contrib.import_export.forms import SelectableFieldsExportForm

from .models import Payment, PayoutRequest
from .services import (
    ADMIN_ROLES,
    approve_payout,
    mark_payout_as_failed,
    mark_payout_as_paid,
    reject_payout,
)


ALLOWED_ADMIN_PAYOUT_TRANSITIONS = {
    PayoutRequest.Status.PENDING: {
        PayoutRequest.Status.APPROVED,
        PayoutRequest.Status.REJECTED,
        PayoutRequest.Status.PAID,  # atomically runs approve_payout() then mark_payout_as_paid()
    },
    PayoutRequest.Status.APPROVED: {
        PayoutRequest.Status.PAID,
        PayoutRequest.Status.FAILED,
    },
    PayoutRequest.Status.REJECTED: set(),
    PayoutRequest.Status.PAID: set(),
    PayoutRequest.Status.FAILED: set(),
}


class PayoutRequestAdminForm(forms.ModelForm):
    class Meta:
        model = PayoutRequest
        fields = (
            "status",
            "rejection_reason",
            "failed_reason",
        )

    def __init__(self, *args, **kwargs):
        self.request_user = kwargs.pop("request_user", None)
        super().__init__(*args, **kwargs)
        self.fields["status"].choices = list(PayoutRequest.Status.choices)
        self.fields["status"].help_text = (
            "All payout statuses run through Payment services and update Wallet balances atomically. "
            "PENDING->APPROVED debits wallet & releases reserved_balance; "
            "PENDING->REJECTED releases reserved_balance; "
            "PENDING->PAID approves (debits wallet) then marks paid; "
            "APPROVED->PAID marks paid; "
            "APPROVED->FAILED refunds wallet (requires failed reason)."
        )
        self.fields["rejection_reason"].required = False
        self.fields["failed_reason"].required = False

    def clean_rejection_reason(self):
        return (self.cleaned_data.get("rejection_reason") or "").strip()

    def clean_failed_reason(self):
        return (self.cleaned_data.get("failed_reason") or "").strip()

    def clean(self):
        cleaned = super().clean()
        if not self.instance or not self.instance.pk:
            return cleaned

        old_status = self.instance.status
        new_status = cleaned.get("status")
        if not new_status or new_status == old_status:
            return cleaned

        allowed = ALLOWED_ADMIN_PAYOUT_TRANSITIONS.get(old_status, set())
        if new_status not in allowed:
            allowed_label = ", ".join(sorted(allowed)) if allowed else "none (terminal state)"
            raise forms.ValidationError(
                f"Cannot change payout status from {old_status} to {new_status}. "
                f"Allowed transitions: {allowed_label}."
            )

        if self.request_user is not None:
            if getattr(self.request_user, "role", None) not in ADMIN_ROLES:
                raise forms.ValidationError(
                    "Your user role is not allowed to manage payout requests."
                )
            if self.instance.member.user_id == self.request_user.pk:
                raise forms.ValidationError(
                    "You cannot manage your own payout request."
                )

        if new_status == PayoutRequest.Status.REJECTED and not cleaned.get("rejection_reason"):
            self.add_error(
                "rejection_reason",
                "A rejection reason is required when rejecting a payout request.",
            )

        if new_status == PayoutRequest.Status.FAILED and not cleaned.get("failed_reason"):
            self.add_error(
                "failed_reason",
                "A failure reason is required when marking a payout request as FAILED.",
            )

        return cleaned


class PaymentResource(resources.ModelResource):
    class Meta:
        model = Payment
        fields = (
            "id",
            "order__order_number",
            "wallet_top_up__reference_code",
            "payment_method",
            "payer_type",
            "amount",
            "status",
            "provider",
            "provider_transaction_id",
            "paid_at",
            "created_at",
        )
        export_order = fields


class PayoutRequestResource(resources.ModelResource):
    class Meta:
        model = PayoutRequest
        fields = (
            "id",
            "member__referral_code",
            "amount",
            "iban",
            "status",
            "reviewed_by__phone_number",
            "created_at",
            "reviewed_at",
            "paid_at",
        )
        export_order = fields


@admin.register(Payment)
class PaymentAdmin(ExportMixin, ModelAdmin):
    resource_class = PaymentResource
    export_form_class = SelectableFieldsExportForm
    list_filter_submit = True

    list_display = (
        "id",
        "order",
        "wallet_top_up",
        "payment_method",
        "payer_type",
        "amount",
        "status",
        "provider",
        "created_at",
        "paid_at",
    )

    list_filter = (
        "status",
        "payment_method",
        "payer_type",
        "provider",
        ("created_at", RangeDateTimeFilter),
    )

    search_fields = (
        "id",
        "order__order_number",
        "provider_transaction_id",
        "idempotency_key",
    )

    ordering = ("-created_at",)
    list_per_page = 25
    date_hierarchy = "created_at"

    list_select_related = (
        "order",
        "wallet_top_up",
    )

    fields = (
        "order",
        "wallet_top_up",
        "payment_method",
        "payer_type",
        "amount",
        "status",
        "provider",
        "provider_transaction_id",
        "idempotency_key",
        "paid_at",
        "created_at",
    )

    readonly_fields = fields

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(PayoutRequest)
class PayoutRequestAdmin(ExportMixin, ModelAdmin):
    form = PayoutRequestAdminForm
    resource_class = PayoutRequestResource
    export_form_class = SelectableFieldsExportForm
    list_filter_submit = True

    list_display = (
        "id",
        "member",
        "amount",
        "iban",
        "status",
        "reviewed_by",
        "created_at",
        "reviewed_at",
        "paid_at",
    )

    list_filter = (
        "status",
        ("created_at", RangeDateTimeFilter),
        "reviewed_at",
        "paid_at",
    )

    search_fields = (
        "member__user__phone_number",
        "member__referral_code",
        "iban",
        "reviewed_by__phone_number",
    )

    ordering = ("-created_at",)
    list_per_page = 25
    date_hierarchy = "created_at"

    list_select_related = (
        "member",
        "member__user",
        "reviewed_by",
        "failed_by",
    )

    fieldsets = (
        ("Payout Information", {
            "fields": (
                "member",
                "amount",
                "iban",
                "status",
            )
        }),

        ("Review Information", {
            "fields": (
                "reviewed_by",
                "reviewed_at",
                "rejection_reason",
            )
        }),

        ("Payment Information", {
            "fields": (
                "paid_at",
            )
        }),

        ("Failure Information", {
            "fields": (
                "failed_by",
                "failed_at",
                "failed_reason",
            )
        }),

        ("Timestamps", {
            "fields": (
                "created_at",
                "updated_at",
            )
        }),
    )

    readonly_fields = (
        "member",
        "amount",
        "iban",
        "reviewed_by",
        "reviewed_at",
        "paid_at",
        "failed_by",
        "failed_at",
        "created_at",
        "updated_at",
    )

    actions = ("approve_selected_payouts",)

    def get_form(self, request, obj=None, **kwargs):
        base_form = super().get_form(request, obj=obj, **kwargs)

        class RequestBoundForm(base_form):
            def __init__(self, *form_args, **form_kwargs):
                form_kwargs["request_user"] = request.user
                super().__init__(*form_args, **form_kwargs)

        return RequestBoundForm

    def save_model(self, request, obj, form, change):
        if not change:
            return super().save_model(request, obj, form, change)

        existing = PayoutRequest.objects.select_related("member").get(pk=obj.pk)
        new_status = form.cleaned_data["status"]

        if new_status == existing.status:
            # No status transition; keep model constraints clean.
            return

        rejection_reason = form.cleaned_data.get("rejection_reason", "")
        failed_reason = form.cleaned_data.get("failed_reason", "")

        try:
            if existing.status == PayoutRequest.Status.PENDING:
                if new_status == PayoutRequest.Status.APPROVED:
                    approve_payout(
                        payout_request=existing,
                        actor=request.user,
                    )
                elif new_status == PayoutRequest.Status.REJECTED:
                    reject_payout(
                        payout_request=existing,
                        actor=request.user,
                        reason=rejection_reason,
                    )
                elif new_status == PayoutRequest.Status.PAID:
                    with transaction.atomic():
                        approved = approve_payout(
                            payout_request=existing,
                            actor=request.user,
                        )
                        mark_payout_as_paid(
                            payout_request=approved,
                            actor=request.user,
                        )

            elif existing.status == PayoutRequest.Status.APPROVED:
                if new_status == PayoutRequest.Status.PAID:
                    mark_payout_as_paid(
                        payout_request=existing,
                        actor=request.user,
                    )
                elif new_status == PayoutRequest.Status.FAILED:
                    mark_payout_as_failed(
                        payout_request=existing,
                        actor=request.user,
                        reason=failed_reason,
                    )

            obj.refresh_from_db()
        except (ValidationError, PermissionDenied) as exc:
            error_msg = (
                " ".join(str(m) for m in exc.messages)
                if isinstance(exc, ValidationError)
                else str(exc)
            )
            messages.error(request, f"Payout #{existing.pk}: {error_msg}")
            obj.refresh_from_db()

    @admin.action(description="Approve selected pending payout requests (debits wallet & releases reserve)")
    def approve_selected_payouts(modeladmin, request, queryset):
        success_count = 0
        error_count = 0

        for payout in queryset:
            try:
                approve_payout(payout_request=payout, actor=request.user)
                success_count += 1
            except (ValidationError, PermissionDenied) as exc:
                error_count += 1
                msg = (
                    " ".join(str(m) for m in exc.messages)
                    if isinstance(exc, ValidationError)
                    else str(exc)
                )
                messages.error(request, f"Payout #{payout.pk}: {msg}")

        if success_count:
            messages.success(
                request,
                f"{success_count} payout request(s) approved and debited from wallets.",
            )
        if error_count:
            messages.warning(
                request,
                f"{error_count} payout request(s) could not be approved.",
            )

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
