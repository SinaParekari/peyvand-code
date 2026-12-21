import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CreditCard,
  Eye,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { FormInput } from '../../components/forms/FormControls.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { walletApiService } from '../../services/walletApiService.js';
import { validateTopUpAmount } from '../../utils/validators.js';
import { formatNumber } from '../../utils/formatters.js';

const PRESET_AMOUNTS = [1000000, 2500000, 5000000, 10000000];
const MIN_TOPUP_AMOUNT = 100000;
const MAX_TOPUP_AMOUNT = 50000000;
const PAGE_SIZE = 10;

const TOPUP_FLOW_STEPS = [
  '۱. وارد کردن مبلغ شارژ',
  '۲. ایجاد درخواست شارژ در سرور',
  '۳. انتقال به درگاه پرداخت آزمایشی زیبال',
  '۴. انجام یا لغو پرداخت توسط کاربر',
  '۵. تأیید مستقیم تراکنش توسط سرور',
  '۶. واریز قطعی به موجودی کیف پول',
];

export default function WalletTopUpPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [walletBalance, setWalletBalance] = useState(0);
  const [walletActive, setWalletActive] = useState(true);
  const [walletLoading, setWalletLoading] = useState(true);

  const [topUps, setTopUps] = useState([]);
  const [topUpsCount, setTopUpsCount] = useState(0);
  const [topUpsPage, setTopUpsPage] = useState(1);
  const [topUpsLoading, setTopUpsLoading] = useState(true);
  const [topUpsError, setTopUpsError] = useState('');

  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [submitAlert, setSubmitAlert] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadWallet = useCallback(async () => {
    setWalletLoading(true);
    try {
      const res = await walletApiService.getMyWallet();
      if (res.ok && res.wallet) {
        setWalletBalance(res.wallet.balance);
        setWalletActive(res.wallet.isActive);
      }
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const loadTopUps = useCallback(async () => {
    setTopUpsLoading(true);
    setTopUpsError('');
    try {
      const res = await walletApiService.listTopUps({ page: topUpsPage });
      if (!res.ok) {
        setTopUpsError(res.message || 'خطا در دریافت سوابق شارژ کیف پول.');
        setTopUps([]);
        setTopUpsCount(0);
        return;
      }
      setTopUps(res.results);
      setTopUpsCount(res.count);
    } finally {
      setTopUpsLoading(false);
    }
  }, [topUpsPage]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  useEffect(() => {
    loadTopUps();
  }, [loadTopUps]);

  const handleContinueToPayment = async (e) => {
    e.preventDefault();
    setSubmitAlert(null);

    const validationError = validateTopUpAmount(amount, {
      min: MIN_TOPUP_AMOUNT,
      max: MAX_TOPUP_AMOUNT,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const result = await walletApiService.createTopUp(Number(amount));

      if (!result.ok) {
        if (result.fieldErrors?.amount) {
          setError(result.fieldErrors.amount);
        }
        setSubmitAlert({
          variant: 'error',
          title: 'خطا در شروع فرآیند پرداخت',
          message: result.message,
          topupId: result.topupId || '',
        });
        await loadTopUps();
        return;
      }

      if (result.paymentUrl && result.topupId) {
        try {
          window.sessionStorage.setItem(
            `peyvand_topup_payment_url_${result.topupId}`,
            result.paymentUrl
          );
        } catch {
          // Ignore storage restrictions
        }
      }

      setAmount('');
      showToast({
        title: 'درخواست شارژ کیف پول ایجاد شد',
        description: `درخواست #${result.topupId} آماده انتقال به درگاه پرداخت زیبال است.`,
        type: 'success',
      });

      navigate(`/wallet/top-up/${result.topupId}/pay`, {
        state: {
          topupId: result.topupId,
          referenceCode: result.referenceCode,
          amount: result.amount,
          paymentUrl: result.paymentUrl,
        },
      });
    } finally {
      setSubmitting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(topUpsCount / PAGE_SIZE));

  const columns = [
    {
      key: 'id',
      label: 'شناسه',
      render: (row) => (
        <span className="font-numeric text-xs font-semibold text-[#3867E8]" dir="ltr">
          #{row.id}
        </span>
      ),
    },
    {
      key: 'referenceCode',
      label: 'کد مرجع',
      render: (row) => (
        <span className="font-numeric text-xs text-[#64748B] max-w-[180px] block truncate" dir="ltr">
          {row.referenceCode || '—'}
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
      key: 'createdAt',
      label: 'تاریخ ایجاد',
      render: (row) => <span className="font-numeric text-xs text-[#64748B]">{row.createdAt}</span>,
    },
    {
      key: 'paidAt',
      label: 'تاریخ پرداخت',
      render: (row) => (
        <span className="font-numeric text-xs text-[#64748B]">
          {row.paidAt || '—'}
        </span>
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
            navigate(`/wallet/top-up/${row.id}`);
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
        subtitle="افزایش موجودی کیف پول از طریق درگاه پرداخت آزمایشی زیبال برای پرداخت سریع قیمت عضو سفارش‌ها."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Top-Up Form */}
        <div className="lg:col-span-7 bg-white border border-[#E3E8F0] rounded-xl p-6 space-y-5">
          <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#64748B]">موجودی فعلی کیف پول</span>
            {walletLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#3867E8]" />
            ) : (
              <MoneyDisplay amount={walletBalance} size="lg" />
            )}
          </div>

          {!walletActive && !walletLoading && (
            <AuthAlert
              variant="warning"
              title="کیف پول غیرفعال است"
              message="در حال حاضر امکان ثبت درخواست شارژ جدید برای کیف پول شما وجود ندارد."
            />
          )}

          {submitAlert && (
            <div className="space-y-2">
              <AuthAlert
                variant={submitAlert.variant}
                title={submitAlert.title}
                message={submitAlert.message}
              />
              {submitAlert.topupId && (
                <div className="flex justify-end">
                  <Link
                    to={`/wallet/top-up/${submitAlert.topupId}`}
                    className="text-xs font-medium text-[#3867E8] hover:underline"
                  >
                    مشاهده جزئیات درخواست #{submitAlert.topupId}
                  </Link>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleContinueToPayment} className="space-y-4" noValidate>
            <FormInput
              id="topup-amount"
              label="مبلغ شارژ (تومان / ریال درگاه)"
              required
              type="number"
              dir="ltr"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (error) setError('');
                if (submitAlert) setSubmitAlert(null);
              }}
              error={error}
              disabled={submitting || !walletActive}
              hint={`حداقل ${formatNumber(MIN_TOPUP_AMOUNT)} و حداکثر ${formatNumber(
                MAX_TOPUP_AMOUNT
              )}`}
              placeholder="مثال: 2500000"
            />

            <div>
              <span className="text-xs text-[#64748B] block mb-2">مبالغ پیشنهادی سریع</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PRESET_AMOUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={submitting || !walletActive}
                    onClick={() => {
                      setAmount(String(preset));
                      setError('');
                      if (submitAlert) setSubmitAlert(null);
                    }}
                    className={`h-9 rounded-lg border text-xs font-numeric font-medium transition-colors disabled:opacity-60 ${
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
              disabled={submitting || !walletActive}
              className="w-full h-11 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <CreditCard className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? 'در حال اتصال به درگاه زیبال...'
                  : 'ادامه و انتقال به درگاه پرداخت زیبال'}
              </span>
            </button>
          </form>
        </div>

        {/* 6-Step Visual Process */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#E3E8F0] rounded-xl p-5">
            <h2 className="text-sm font-semibold text-[#182230] pb-3 border-b border-[#E3E8F0]">
              مراحل فرآیند شارژ کیف پول
            </h2>
            <ol className="mt-4 space-y-3">
              {TOPUP_FLOW_STEPS.map((stepText, idx) => {
                const isHighlighted = idx === 0;
                return (
                  <li key={stepText} className="flex items-center gap-3 text-xs">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-numeric font-bold shrink-0 ${
                        isHighlighted
                          ? 'bg-[#3867E8] text-white'
                          : 'bg-[#F5F7FB] text-[#64748B] border border-[#E3E8F0]'
                      }`}
                    >
                      {idx + 1}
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
              تأیید نهایی تراکنش بانکی و ثبت رکورد CREDIT در کیف پول منحصراً در سمت سرور و پس از بازگشت از درگاه زیبال انجام می‌گیرد.
            </span>
          </div>
        </div>
      </div>

      {/* Previous Top-Up Requests */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#182230]">سوابق درخواست‌های شارژ کیف پول</h2>
          <span className="text-xs text-[#64748B] font-numeric">{topUpsCount} درخواست</span>
        </div>

        {topUpsError && !topUpsLoading ? (
          <div className="space-y-3">
            <AuthAlert
              variant="error"
              title="خطا در دریافت سوابق شارژ"
              message={topUpsError}
            />
            <button
              type="button"
              onClick={loadTopUps}
              className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تلاش مجدد</span>
            </button>
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={topUps}
            loading={topUpsLoading}
            onRowClick={(row) => navigate(`/wallet/top-up/${row.id}`)}
            emptyTitle="درخواست شارژی ثبت نشده است"
            emptyDescription="اولین درخواست شارژ کیف پول خود را از فرم بالا ثبت کنید."
            pagination={{
              currentPage: Math.min(topUpsPage, totalPages),
              totalPages,
              totalItems: topUpsCount,
              pageSize: PAGE_SIZE,
              onPageChange: setTopUpsPage,
            }}
          />
        )}
      </section>
    </div>
  );
}
