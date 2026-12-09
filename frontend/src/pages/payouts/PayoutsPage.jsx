import React, { useMemo, useState } from 'react';
import { Banknote, Eye, ShieldAlert, AlertTriangle } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { FormInput, FormSelect, FormTextarea } from '../../components/forms/FormControls.jsx';
import { ConfirmationDialog, Modal } from '../../components/common/Modal.jsx';
import { ActivityTimeline } from '../../components/common/FeedbackStates.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { validatePayoutForm } from '../../utils/validators.js';
import { formatNumber } from '../../utils/formatters.js';

const PAGE_SIZE = 6;

export default function PayoutsPage() {
  const { profile, wallet, payoutRequests, createPayoutRequest } = useMemberApp();
  const { showToast } = useToast();

  const [formValues, setFormValues] = useState({
    amount: '',
    sheba: 'IR420170000000219485120004',
    accountHolder: profile.fullName,
    bankName: 'بانک ملی ایران',
    description: '',
  });
  const [errors, setErrors] = useState({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [selectedPayout, setSelectedPayout] = useState(null);

  const filteredPayouts = useMemo(() => {
    return payoutRequests.filter((p) => statusFilter === 'ALL' || p.status === statusFilter);
  }, [payoutRequests, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredPayouts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedData = filteredPayouts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleFieldChange = (field) => (e) => {
    const val = e.target.value;
    setFormValues((prev) => ({ ...prev, [field]: val }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleRequestSubmit = (e) => {
    e.preventDefault();
    const validationErrors = validatePayoutForm(formValues, wallet.balance, {
      minPayout: wallet.minPayoutAmount,
    });
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmPayout = () => {
    const created = createPayoutRequest(formValues);
    setConfirmOpen(false);
    setFormValues((prev) => ({ ...prev, amount: '', description: '' }));
    setPage(1);
    showToast({
      title: 'درخواست برداشت ثبت شد',
      description: `درخواست ${created?.id} جهت بررسی واحد مالی شرکت در صف انتظار قرار گرفت.`,
      type: 'success',
    });
  };

  const columns = [
    {
      key: 'id',
      label: 'شناسه درخواست',
      render: (row) => (
        <span className="font-numeric text-xs font-medium text-[#3867E8]" dir="ltr">
          {row.id}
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
      label: 'تاریخ ثبت درخواست',
      render: (row) => <span className="font-numeric text-xs text-[#64748B]">{row.requestedAt}</span>,
    },
    {
      key: 'status',
      label: 'وضعیت',
      render: (row) => <StatusBadge status={row.status} />,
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
            setSelectedPayout(row);
          }}
          aria-label={`جزئیات درخواست برداشت ${row.id}`}
          className="h-8 px-2.5 rounded-md border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1"
        >
          <Eye className="w-3.5 h-3.5 text-[#3867E8]" />
          <span>مشاهده</span>
        </button>
      ),
    },
  ];

  const amountNum = Number(formValues.amount) || 0;
  const exceedsBalance = amountNum > wallet.balance;

  return (
    <div className="space-y-6">
      <PageHeader
        title="درخواست‌های برداشت وجه"
        subtitle="ثبت درخواست تسویه از موجودی کیف پول به حساب بانکی و پیگیری وضعیت بررسی واحد مالی."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Create Payout Request Form */}
        <section className="lg:col-span-5 bg-white border border-[#E3E8F0] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#182230]">ثبت درخواست برداشت جدید</h2>
            <p className="text-xs text-[#64748B] mt-1">
              مبلغ درخواستی نمی‌تواند از موجودی قابل برداشت کیف پول بیشتر باشد.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#64748B]">موجودی قابل برداشت کیف پول</span>
              <MoneyDisplay amount={wallet.balance} size="md" />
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

          <form onSubmit={handleRequestSubmit} className="space-y-4" noValidate>
            <FormInput
              id="payout-amount"
              label="مبلغ درخواستی برداشت (تومان)"
              required
              type="number"
              dir="ltr"
              value={formValues.amount}
              onChange={handleFieldChange('amount')}
              error={errors.amount}
              hint={`حداقل برداشت: ${formatNumber(wallet.minPayoutAmount)} تومان`}
              placeholder="مثال: 2000000"
            />

            <FormInput
              id="payout-sheba"
              label="شماره شبا (IBAN)"
              required
              dir="ltr"
              value={formValues.sheba}
              onChange={handleFieldChange('sheba')}
              error={errors.sheba}
              placeholder="IR000000000000000000000000"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormInput
                id="payout-holder"
                label="نام صاحب حساب"
                required
                value={formValues.accountHolder}
                onChange={handleFieldChange('accountHolder')}
                error={errors.accountHolder}
              />
              <FormSelect
                id="payout-bank"
                label="نام بانک"
                value={formValues.bankName}
                onChange={handleFieldChange('bankName')}
                options={[
                  { value: 'بانک ملی ایران', label: 'بانک ملی ایران' },
                  { value: 'بانک ملت', label: 'بانک ملت' },
                  { value: 'بانک سامان', label: 'بانک سامان' },
                  { value: 'بانک پاسارگاد', label: 'بانک پاسارگاد' },
                  { value: 'بانک تجارت', label: 'بانک تجارت' },
                ]}
              />
            </div>

            <FormTextarea
              id="payout-desc"
              label="توضیحات درخواست (اختیاری)"
              rows={2}
              value={formValues.description}
              onChange={handleFieldChange('description')}
              placeholder="توضیح دلخواه جهت پیگیری مالی"
            />

            <button
              type="submit"
              className="w-full h-11 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Banknote className="w-4 h-4" />
              <span>بررسی و ثبت درخواست برداشت</span>
            </button>
          </form>

          <div className="p-3.5 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] flex items-start gap-2 text-xs text-[#64748B] leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-[#3867E8] shrink-0 mt-0.5" />
            <span>
              تایید، رد یا ثبت واریز بانکی درخواست‌های برداشت منحصراً توسط واحد مالی شرکت انجام می‌شود و عضو امکان تایید درخواست خود را ندارد.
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
                { id: 'PENDING', label: 'در انتظار بررسی' },
                { id: 'APPROVED', label: 'تاییدشده' },
                { id: 'PAID', label: 'پرداخت‌شده' },
                { id: 'REJECTED', label: 'ردشده' },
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

          <DataTable
            columns={columns}
            data={pagedData}
            onRowClick={setSelectedPayout}
            emptyTitle="درخواست برداشتی با این وضعیت یافت نشد"
            pagination={{
              currentPage: safePage,
              totalPages,
              totalItems: filteredPayouts.length,
              pageSize: PAGE_SIZE,
              onPageChange: setPage,
            }}
          />
        </section>
      </div>

      {/* Confirmation Dialog before submitting */}
      <ConfirmationDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmPayout}
        title="تایید نهایی ثبت درخواست برداشت"
        description={
          <div className="space-y-2">
            <p>
              درخواست برداشت به مبلغ{' '}
              <strong className="font-numeric text-[#182230]">
                {formatNumber(formValues.amount)} تومان
              </strong>{' '}
              به شماره شبای زیر ثبت خواهد شد:
            </p>
            <p className="font-numeric text-xs bg-[#F5F7FB] p-2.5 rounded-lg border border-[#E3E8F0]" dir="ltr">
              {formValues.sheba}
            </p>
            <p className="text-xs text-[#64748B]">
              پس از ثبت، درخواست با وضعیت «در انتظار بررسی» به واحد مالی ارسال می‌گردد.
            </p>
          </div>
        }
        confirmLabel="ثبت قطعی درخواست"
        cancelLabel="ویرایش اطلاعات"
      />

      {/* Payout Detail Modal */}
      <Modal
        open={Boolean(selectedPayout)}
        onClose={() => setSelectedPayout(null)}
        title={`جزئیات درخواست برداشت ${selectedPayout?.id || ''}`}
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
                <StatusBadge status={selectedPayout.status} />
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">تاریخ ثبت درخواست</span>
                <span className="font-numeric text-xs text-[#182230]">
                  {selectedPayout.requestedAt}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">شماره شبا</span>
                <span className="font-numeric text-xs text-[#182230]" dir="ltr">
                  {selectedPayout.sheba}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">صاحب حساب و بانک</span>
                <span className="text-xs font-medium text-[#182230]">
                  {selectedPayout.accountHolder} · {selectedPayout.bankName}
                </span>
              </div>
              {selectedPayout.externalReference && (
                <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                  <span className="text-[#64748B]">کد پیگیری بانکی (پایا)</span>
                  <span className="font-numeric text-xs font-semibold text-[#159B76]" dir="ltr">
                    {selectedPayout.externalReference}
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

            {selectedPayout.statusHistory && selectedPayout.statusHistory.length > 0 && (
              <div className="pt-2">
                <h3 className="text-xs font-semibold text-[#64748B] mb-3">تاریخچه وضعیت درخواست</h3>
                <ActivityTimeline
                  items={selectedPayout.statusHistory.map((item, idx) => ({
                    key: `${item.status}-${idx}`,
                    label: item.label,
                    date: item.date,
                    completed: true,
                    isDanger: item.status === 'REJECTED',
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
