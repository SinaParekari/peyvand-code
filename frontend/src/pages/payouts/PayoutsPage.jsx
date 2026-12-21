import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Eye,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { FormInput } from '../../components/forms/FormControls.jsx';
import { ConfirmationDialog, Modal } from '../../components/common/Modal.jsx';
import { ActivityTimeline } from '../../components/common/FeedbackStates.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { payoutApiService } from '../../services/payoutApiService.js';
import { formatNumber } from '../../utils/formatters.js';

const PAGE_SIZE = 6;

const PAYOUT_STATUS_LABEL = {
  PENDING: 'در انتظار بررسی',
  APPROVED: 'تأییدشده',
  PAID: 'پرداخت‌شده',
  REJECTED: 'ردشده',
  FAILED: 'ناموفق (بازگشت به کیف پول)',
};

export default function PayoutsPage() {
  const {
    wallet,
    fetchWallet,
    payoutRequests,
    payoutsLoading,
    payoutsError,
    fetchPayouts,
    createPayoutRequest,
  } = useMemberApp();
  const { showToast } = useToast();

  const [amount, setAmount] = useState('');
  const [amountError, setAmountError] = useState('');
  const [submitAlert, setSubmitAlert] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [selectedPayout, setSelectedPayout] = useState(null);
  const [loadingDetailId, setLoadingDetailId] = useState(null);

  useEffect(() => {
    fetchWallet();
    fetchPayouts();
  }, [fetchWallet, fetchPayouts]);

  const filteredPayouts = useMemo(() => {
    return payoutRequests.filter((p) => statusFilter === 'ALL' || p.status === statusFilter);
  }, [payoutRequests, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredPayouts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedData = filteredPayouts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const amountNum = Number(amount) || 0;
  const availableBalance = Number(
    wallet.availableBalance ?? wallet.balance - wallet.reservedBalance
  );
  const exceedsBalance = amountNum > availableBalance;

  const handleRequestSubmit = (e) => {
    e.preventDefault();
    setSubmitAlert(null);

    if (!amount || Number.isNaN(amountNum) || amountNum <= 0) {
      setAmountError('مبلغ درخواستی برداشت را به‌صورت عددی بزرگ‌تر از صفر وارد کنید.');
      return;
    }

    if (amountNum > availableBalance) {
      setAmountError('مبلغ درخواستی نمی‌تواند از موجودی قابل برداشت کیف پول بیشتر باشد.');
      return;
    }

    setAmountError('');
    setConfirmOpen(true);
  };

  const handleConfirmPayout = async () => {
    setConfirmOpen(false);
    setSubmitAlert(null);
    setSubmitting(true);
    try {
      const result = await createPayoutRequest(amountNum);

      if (!result.ok) {
        if (result.fieldErrors?.amount) {
          setAmountError(result.fieldErrors.amount);
        }
        setSubmitAlert({
          variant: 'error',
          title: 'ثبت درخواست برداشت انجام نشد',
          message: result.message,
        });
        return;
      }

      setAmount('');
      setAmountError('');
      setPage(1);
      setSubmitAlert({
        variant: 'success',
        title: 'درخواست برداشت با موفقیت ثبت شد',
        message: `درخواست #${result.payout?.id} به مبلغ ${formatNumber(
          result.payout?.amount || amountNum
        )} تومان برای بررسی واحد مالی ثبت گردید.`,
      });
      showToast({
        title: 'درخواست برداشت ثبت شد',
        description: `درخواست #${result.payout?.id} در صف بررسی واحد مالی قرار گرفت.`,
        type: 'success',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenDetail = async (row) => {
    setLoadingDetailId(row.id);
    setSelectedPayout(row);
    try {
      const res = await payoutApiService.getPayoutDetail(row.id);
      if (res.ok && res.payout) {
        setSelectedPayout(res.payout);
      }
    } finally {
      setLoadingDetailId(null);
    }
  };

  const columns = [
    {
      key: 'id',
      label: 'شناسه',
      render: (row) => (
        <span className="font-numeric text-xs font-medium text-[#3867E8]" dir="ltr">
          #{row.id}
        </span>
      ),
    },
    {
      key: 'amount',
      label: 'مبلغ درخواستی',
      render: (row) => <MoneyDisplay amount={row.amount} size="sm" />,
    },
    {
      key: 'requestedAt',
      label: 'تاریخ ثبت',
      render: (row) => <span className="font-numeric text-xs text-[#64748B]">{row.requestedAt}</span>,
    },
    {
      key: 'status',
      label: 'وضعیت',
      render: (row) => (
        <StatusBadge
          status={row.status}
          customLabel={PAYOUT_STATUS_LABEL[row.status] || row.status}
        />
      ),
    },
    {
      key: 'paidAt',
      label: 'تاریخ پرداخت',
      render: (row) => (
        <span className="font-numeric text-xs text-[#64748B]">{row.paidAt || '—'}</span>
      ),
    },
    {
      key: 'actions',
      label: 'جزئیات',
      align: 'end',
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleOpenDetail(row);
          }}
          aria-label={`جزئیات درخواست برداشت ${row.id}`}
          className="h-8 px-2.5 rounded-md border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1"
        >
          {loadingDetailId === row.id ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#3867E8]" />
          ) : (
            <Eye className="w-3.5 h-3.5 text-[#3867E8]" />
          )}
          <span>مشاهده</span>
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="درخواست‌های برداشت وجه"
        subtitle="ثبت درخواست تسویه از موجودی قابل برداشت کیف پول به شماره شبای ثبت‌شده در حساب عضو و پیگیری وضعیت بررسی واحد مالی."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Create Payout Request Form */}
        <section className="lg:col-span-5 bg-white border border-[#E3E8F0] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#182230]">ثبت درخواست برداشت جدید</h2>
            <p className="text-xs text-[#64748B] mt-1">
              مبلغ برداشت به شماره شبای (IBAN) ثبت‌شده در پروفایل عضویت شما واریز می‌شود.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#64748B]">موجودی کل کیف پول</span>
              <MoneyDisplay amount={wallet.balance} size="sm" />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#64748B]">رزروشده (برداشت‌های در انتظار)</span>
              <MoneyDisplay amount={wallet.reservedBalance} size="sm" tone="warning" />
            </div>
            <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E3E8F0]">
              <span className="font-medium text-[#182230]">موجودی قابل برداشت</span>
              <MoneyDisplay amount={availableBalance} size="md" tone="success" />
            </div>
            {amountNum > 0 && (
              <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E3E8F0]">
                <span className="text-[#64748B]">مبلغ درخواستی شما</span>
                <MoneyDisplay
                  amount={amountNum}
                  size="sm"
                  tone={exceedsBalance ? 'danger' : 'royal'}
                />
              </div>
            )}
          </div>

          {!wallet.isActive && (
            <AuthAlert
              variant="warning"
              title="کیف پول غیرفعال است"
              message="در حال حاضر امکان ثبت درخواست برداشت جدید برای این کیف پول وجود ندارد."
            />
          )}

          {submitAlert && (
            <AuthAlert
              variant={submitAlert.variant}
              title={submitAlert.title}
              message={submitAlert.message}
            />
          )}

          <form onSubmit={handleRequestSubmit} className="space-y-4" noValidate>
            <FormInput
              id="payout-amount"
              label="مبلغ درخواستی برداشت (تومان / ریال)"
              required
              type="number"
              dir="ltr"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (amountError) setAmountError('');
                if (submitAlert) setSubmitAlert(null);
              }}
              error={amountError}
              disabled={submitting || !wallet.isActive}
              hint="حداقل مبلغ مجاز طبق تنظیمات فعال سیستم در سرور بررسی می‌شود."
              placeholder="مثال: 2000000"
            />

            <button
              type="submit"
              disabled={submitting || !wallet.isActive}
              className="w-full h-11 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Banknote className="w-4 h-4" />
              )}
              <span>
                {submitting ? 'در حال ثبت درخواست...' : 'بررسی و ثبت درخواست برداشت'}
              </span>
            </button>
          </form>

          <div className="p-3.5 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] flex items-start gap-2 text-xs text-[#64748B] leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-[#3867E8] shrink-0 mt-0.5" />
            <span>
              تأیید، رد یا ثبت واریز بانکی درخواست‌های برداشت منحصراً توسط واحد مالی شرکت انجام می‌شود و پس از ثبت، مبلغ درخواست تا زمان بررسی رزرو خواهد شد.
            </span>
          </div>
        </section>

        {/* Payout History */}
        <section className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-[#E3E8F0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#182230]">تاریخچه درخواست‌های برداشت</h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'ALL', label: 'همه' },
                { id: 'PENDING', label: 'در انتظار' },
                { id: 'APPROVED', label: 'تأییدشده' },
                { id: 'PAID', label: 'پرداخت‌شده' },
                { id: 'REJECTED', label: 'ردشده' },
                { id: 'FAILED', label: 'ناموفق' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st.id);
                    setPage(1);
                  }}
                  className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors ${
                    statusFilter === st.id
                      ? 'bg-[#3867E8] text-white'
                      : 'bg-[#F5F7FB] text-[#64748B] hover:text-[#182230]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {payoutsError && !payoutsLoading ? (
            <div className="space-y-3">
              <AuthAlert
                variant="error"
                title="خطا در دریافت تاریخچه برداشت‌ها"
                message={payoutsError}
              />
              <button
                type="button"
                onClick={fetchPayouts}
                className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>تلاش مجدد</span>
              </button>
            </div>
          ) : (
            <DataTable
              columns={columns}
              data={pagedData}
              loading={payoutsLoading}
              onRowClick={handleOpenDetail}
              emptyTitle="درخواست برداشتی با این وضعیت یافت نشد"
              pagination={{
                currentPage: safePage,
                totalPages,
                totalItems: filteredPayouts.length,
                pageSize: PAGE_SIZE,
                onPageChange: setPage,
              }}
            />
          )}
        </section>
      </div>

      {/* Confirmation Dialog before submitting */}
      <ConfirmationDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmPayout}
        title="تأیید نهایی ثبت درخواست برداشت"
        description={
          <div className="space-y-2">
            <p>
              درخواست برداشت به مبلغ{' '}
              <strong className="font-numeric text-[#182230]">
                {formatNumber(amountNum)}
              </strong>{' '}
              ثبت شده و به شماره شبای ثبت‌شده در پروفایل عضویت شما ارسال خواهد شد.
            </p>
            <p className="text-xs text-[#64748B]">
              پس از ثبت، مبلغ درخواست تا تعیین تکلیف توسط واحد مالی در موجودی کیف پول شما رزرو می‌گردد.
            </p>
          </div>
        }
        confirmLabel="ثبت قطعی درخواست"
        cancelLabel="انصراف"
      />

      {/* Payout Detail Modal */}
      <Modal
        open={Boolean(selectedPayout)}
        onClose={() => setSelectedPayout(null)}
        title={`جزئیات درخواست برداشت #${selectedPayout?.id || ''}`}
      >
        {selectedPayout && (
          <div className="space-y-4 text-sm">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">مبلغ درخواستی</span>
                <MoneyDisplay amount={selectedPayout.amount} size="md" />
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">وضعیت فعلی</span>
                <StatusBadge
                  status={selectedPayout.status}
                  customLabel={PAYOUT_STATUS_LABEL[selectedPayout.status] || selectedPayout.status}
                />
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">تاریخ ثبت درخواست</span>
                <span className="font-numeric text-xs text-[#182230]">
                  {selectedPayout.createdAt || selectedPayout.requestedAt}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">شماره شبا (IBAN)</span>
                <span className="font-numeric text-xs text-[#182230]" dir="ltr">
                  {selectedPayout.iban || '—'}
                </span>
              </div>
              {selectedPayout.paymentTrackingCode && (
                <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                  <span className="text-[#64748B]">کد پیگیری بانکی</span>
                  <span className="font-numeric text-xs font-semibold text-[#159B76]" dir="ltr">
                    {selectedPayout.paymentTrackingCode}
                  </span>
                </div>
              )}
              {selectedPayout.paidAtTime && (
                <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                  <span className="text-[#64748B]">تاریخ پرداخت</span>
                  <span className="font-numeric text-xs text-[#182230]">
                    {selectedPayout.paidAtTime}
                  </span>
                </div>
              )}
            </div>

            {selectedPayout.rejectionReason && (
              <div className="p-3.5 rounded-lg bg-[#D9534F]/8 border border-[#D9534F]/25 flex items-start gap-2.5 text-xs text-[#B03430] leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">دلیل رد درخواست:</p>
                  <p className="mt-0.5">{selectedPayout.rejectionReason}</p>
                </div>
              </div>
            )}

            {selectedPayout.failedReason && (
              <div className="p-3.5 rounded-lg bg-[#D9534F]/8 border border-[#D9534F]/25 flex items-start gap-2.5 text-xs text-[#B03430] leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">علت ناموفق بودن واریز (مبلغ به کیف پول برگشت داده شد):</p>
                  <p className="mt-0.5">{selectedPayout.failedReason}</p>
                </div>
              </div>
            )}

            {selectedPayout.statusHistory && selectedPayout.statusHistory.length > 0 && (
              <div className="pt-2">
                <h3 className="text-xs font-semibold text-[#64748B] mb-3">تاریخچه وضعیت درخواست</h3>
                <ActivityTimeline
                  items={selectedPayout.statusHistory.map((item, idx) => ({
                    key: `${item.status}-${idx}`,
                    label: item.label,
                    date: item.date,
                    completed: true,
                    isDanger: item.status === 'REJECTED' || item.status === 'FAILED',
                  }))}
                />
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
