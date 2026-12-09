import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CreditCard,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Eye,
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { FormInput } from '../../components/forms/FormControls.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { validateTopUpAmount } from '../../utils/validators.js';
import { formatNumber } from '../../utils/formatters.js';

const PRESET_AMOUNTS = [1000000, 2500000, 5000000, 10000000];

const TOPUP_FLOW_STEPS = [
  '۱. وارد کردن مبلغ شارژ',
  '۲. ایجاد درخواست در انتظار پرداخت',
  '۳. شروع فرآیند پرداخت',
  '۴. انتقال به درگاه پرداخت / شبیه‌ساز',
  '۵. تایید تراکنش توسط سرور',
  '۶. واریز قطعی به موجودی کیف پول',
];

export default function WalletTopUpPage() {
  const { wallet, topUpRequests, createTopUpRequest } = useMemberApp();
  const { showToast } = useToast();

  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [activeGatewayRequest, setActiveGatewayRequest] = useState(null);
  const [selectedTopUp, setSelectedTopUp] = useState(null);

  const handleContinueToPayment = (e) => {
    e.preventDefault();
    const validationError = validateTopUpAmount(amount, {
      min: wallet.minTopUpAmount,
      max: wallet.maxTopUpAmount,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    const created = createTopUpRequest(Number(amount));
    setActiveGatewayRequest(created);
    setAmount('');
    setError('');
    showToast({
      title: 'درخواست شارژ کیف پول ایجاد شد',
      description: `شناسه درخواست ${created?.id} در وضعیت انتظار تایید درگاه ثبت گردید.`,
      type: 'info',
    });
  };

  const columns = [
    {
      key: 'id',
      label: 'شناسه شارژ',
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
      key: 'status',
      label: 'وضعیت',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'paymentReference',
      label: 'کد مرجع پرداخت',
      render: (row) => (
        <span className="font-numeric text-xs text-[#64748B]" dir="ltr">
          {row.paymentReference || '—'}
        </span>
      ),
    },
    {
      key: 'createdAt',
      label: 'تاریخ ایجاد',
      render: (row) => <span className="font-numeric text-xs text-[#64748B]">{row.createdAt}</span>,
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
            setSelectedTopUp(row);
          }}
          aria-label={`جزئیات شارژ ${row.id}`}
          className="h-8 px-2.5 rounded-md border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1"
        >
          <Eye className="w-3.5 h-3.5 text-[#3867E8]" />
          <span>مشاهده</span>
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/wallet"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#3867E8]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به کیف پول</span>
        </Link>
      </div>

      <PageHeader
        title="شارژ کیف پول"
        subtitle="افزایش موجودی کیف پول از طریق درگاه پرداخت امن برای پرداخت سریع قیمت عضو سفارش‌ها."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Top-Up Form */}
        <div className="lg:col-span-7 bg-white border border-[#E3E8F0] rounded-xl p-6 space-y-5">
          <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#64748B]">موجودی فعلی کیف پول</span>
            <MoneyDisplay amount={wallet.balance} size="lg" />
          </div>

          <form onSubmit={handleContinueToPayment} className="space-y-4" noValidate>
            <FormInput
              id="topup-amount"
              label="مبلغ شارژ (تومان)"
              required
              type="number"
              dir="ltr"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (error) setError('');
              }}
              error={error}
              hint={`حداقل ${formatNumber(wallet.minTopUpAmount)} تومان و حداکثر ${formatNumber(
                wallet.maxTopUpAmount
              )} تومان`}
              placeholder="مثال: 2500000"
            />

            <div>
              <span className="text-xs text-[#64748B] block mb-2">مبالغ پیشنهادی سریع</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PRESET_AMOUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAmount(String(preset));
                      setError('');
                    }}
                    className={`h-9 rounded-lg border text-xs font-numeric font-medium transition-colors ${
                      Number(amount) === preset
                        ? 'bg-[#3867E8]/10 border-[#3867E8] text-[#254EC0]'
                        : 'bg-white border-[#E3E8F0] text-[#182230] hover:bg-[#F5F7FB]'
                    }`}
                  >
                    {formatNumber(preset)}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-11 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <CreditCard className="w-4 h-4" />
              <span>ادامه و انتقال به درگاه پرداخت</span>
            </button>
          </form>

          {activeGatewayRequest && (
            <div className="p-4 rounded-xl bg-[#E6A23C]/10 border border-[#E6A23C]/35 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#182230] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#A56A0F]" />
                  درخواست {activeGatewayRequest.id} در انتظار تایید درگاه
                </span>
                <StatusBadge status={activeGatewayRequest.status} />
              </div>
              <p className="text-xs text-[#182230] leading-relaxed">
                درخواست شارژ به مبلغ{' '}
                <strong className="font-numeric">
                  {formatNumber(activeGatewayRequest.amount)} تومان
                </strong>{' '}
                ایجاد شد و کد مرجع شبیه‌سازی{' '}
                <code className="font-numeric" dir="ltr">
                  {activeGatewayRequest.paymentReference}
                </code>{' '}
                تخصیص یافت. مطابق قوانین مالی پیوند، رابط کاربری نمی‌تواند به‌صورت مستقل تراکنش را موفق اعلام کند؛ افزایش موجودی صرفاً پس از تایید سرور (Django Callback Verification) انجام می‌شود.
              </p>
            </div>
          )}
        </div>

        {/* 6-Step Visual Process */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#E3E8F0] rounded-xl p-5">
            <h2 className="text-sm font-semibold text-[#182230] pb-3 border-b border-[#E3E8F0]">
              مراحل فرآیند شارژ کیف پول
            </h2>
            <ol className="mt-4 space-y-3">
              {TOPUP_FLOW_STEPS.map((stepText, idx) => {
                const isHighlighted = activeGatewayRequest ? idx < 4 : idx === 0;
                return (
                  <li key={stepText} className="flex items-center gap-3 text-xs">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-numeric font-bold shrink-0 ${
                        isHighlighted
                          ? 'bg-[#3867E8] text-white'
                          : 'bg-[#F5F7FB] text-[#64748B] border border-[#E3E8F0]'
                      }`}
                    >
                      {idx < 3 && activeGatewayRequest ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <span className={isHighlighted ? 'font-medium text-[#182230]' : 'text-[#64748B]'}>
                      {stepText}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="bg-white border border-[#E3E8F0] rounded-xl p-4 flex items-start gap-2.5 text-xs text-[#64748B] leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-[#3867E8] shrink-0 mt-0.5" />
            <span>
              تایید نهایی تراکنش بانکی و ثبت رکورد CREDIT در کیف پول منحصراً در سمت سرور انجام می‌گیرد.
            </span>
          </div>
        </div>
      </div>

      {/* Previous Top-Up Requests */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#182230]">سوابق درخواست‌های شارژ کیف پول</h2>
        <DataTable
          columns={columns}
          data={topUpRequests}
          onRowClick={setSelectedTopUp}
          emptyTitle="درخواست شارژی ثبت نشده است"
        />
      </section>

      {/* Top-Up Detail Modal */}
      <Modal
        open={Boolean(selectedTopUp)}
        onClose={() => setSelectedTopUp(null)}
        title={`جزئیات درخواست شارژ ${selectedTopUp?.id || ''}`}
      >
        {selectedTopUp && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">مبلغ درخواستی</span>
              <MoneyDisplay amount={selectedTopUp.amount} size="md" />
            </div>
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">وضعیت درخواست</span>
              <StatusBadge status={selectedTopUp.status} />
            </div>
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">تاریخ ایجاد</span>
              <span className="font-numeric text-xs text-[#182230]">{selectedTopUp.createdAt}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">تاریخ تکمیل</span>
              <span className="font-numeric text-xs text-[#182230]">
                {selectedTopUp.completedAt || 'در انتظار تایید'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">مرجع پرداخت</span>
              <span className="font-numeric text-xs text-[#182230]" dir="ltr">
                {selectedTopUp.paymentReference || '—'}
              </span>
            </div>

            <div className="pt-2">
              <span className="text-xs font-semibold text-[#64748B] block mb-2">
                تلاش‌های پرداخت ({selectedTopUp.attempts?.length || 0})
              </span>
              <div className="space-y-2">
                {(selectedTopUp.attempts || []).map((att) => (
                  <div
                    key={att.id}
                    className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-[#182230]">{att.gateway}</p>
                      <p className="text-[#64748B] font-numeric mt-0.5">{att.date}</p>
                    </div>
                    <StatusBadge status={att.status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
