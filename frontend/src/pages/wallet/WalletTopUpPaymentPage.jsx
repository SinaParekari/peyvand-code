import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  Lock,
  ShieldCheck,
  TestTube2,
} from 'lucide-react';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { LoadingState } from '../../components/common/FeedbackStates.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { walletApiService } from '../../services/walletApiService.js';
import { useToast } from '../../context/ToastContext.jsx';

function readStoredPaymentUrl(topupId) {
  try {
    return window.sessionStorage.getItem(`peyvand_topup_payment_url_${topupId}`) || '';
  } catch {
    return '';
  }
}

export default function WalletTopUpPaymentPage() {
  const { topupId } = useParams();
  const location = useLocation();
  const { showToast } = useToast();

  const initialState = location.state || {};
  const [paymentUrl, setPaymentUrl] = useState(
    () => initialState.paymentUrl || readStoredPaymentUrl(topupId)
  );
  const [topUp, setTopUp] = useState(() =>
    initialState.amount
      ? {
          id: String(topupId),
          referenceCode: initialState.referenceCode || '',
          amount: Number(initialState.amount),
          status: 'PENDING',
        }
      : null
  );
  const [loading, setLoading] = useState(!topUp);
  const [errorMessage, setErrorMessage] = useState('');
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    let active = true;

    walletApiService.getTopUpDetail(topupId).then((res) => {
      if (!active) return;
      if (res.ok && res.topUp) {
        setTopUp(res.topUp);
        if (res.topUp.status !== 'PENDING') {
          setPaymentUrl('');
        }
      } else if (!topUp) {
        setErrorMessage(res.message || 'خطا در دریافت اطلاعات درخواست پرداخت.');
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [topupId]);

  const handleGoToGateway = () => {
    if (!paymentUrl) return;
    setRedirecting(true);
    window.location.href = paymentUrl;
  };

  const handleCopyUrl = async () => {
    if (!paymentUrl) return;
    try {
      await navigator.clipboard.writeText(paymentUrl);
      showToast({
        title: 'لینک درگاه پرداخت کپی شد',
        description: 'می‌توانید این لینک را در مرورگر باز کنید.',
        type: 'success',
      });
    } catch {
      showToast({
        title: 'لینک درگاه پرداخت',
        description: paymentUrl,
        type: 'info',
      });
    }
  };

  if (loading) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <LoadingState rows={4} />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <Link
          to="/wallet/top-up"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#3867E8]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به صفحه شارژ کیف پول</span>
        </Link>
      </div>

      {/* Branded PEYVAND Payment Handoff Card */}
      <div className="bg-white border border-[#E3E8F0] rounded-2xl overflow-hidden shadow-xs">
        {/* Midnight Navy Header */}
        <div className="bg-[#152238] px-6 py-5 text-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white p-1.5 flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/logo_f5146daa.svg"
                alt="لوگوی پیوند"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-bold">پیوند</span>
                <span className="text-xs font-medium text-[#19A995] ltr-inline">
                  PEYVAND
                </span>
              </div>
              <p className="text-xs text-[#AAB9D0]">یک شبکه، مدیریت شفاف</p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 border border-white/15 text-xs font-medium text-white">
            <TestTube2 className="w-3.5 h-3.5 text-[#19A995]" />
            <span>درگاه آزمایشی زیبال (ZIBAL)</span>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div className="text-center space-y-1.5">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#3867E8]/10 border border-[#3867E8]/20 text-[#3867E8] flex items-center justify-center">
              <CreditCard className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[#182230]">
              انتقال به درگاه پرداخت شارژ کیف پول
            </h1>
            <p className="text-sm text-[#64748B] leading-relaxed">
              درخواست شارژ کیف پول شما با موفقیت ثبت شده و آماده پرداخت در درگاه آزمایشی زیبال است.
            </p>
          </div>

          {errorMessage && (
            <AuthAlert
              variant="error"
              title="خطا در دریافت اطلاعات پرداخت"
              message={errorMessage}
            />
          )}

          {topUp && (
            <dl className="rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] p-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[#64748B]">پذیرنده</dt>
                <dd className="font-semibold text-[#182230]">
                  پلتفرم پیوند (PEYVAND)
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[#64748B]">شناسه درخواست شارژ</dt>
                <dd dir="ltr" className="font-numeric font-semibold text-[#3867E8]">
                  #{topUp.id}
                </dd>
              </div>
              {topUp.referenceCode && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#64748B]">کد مرجع</dt>
                  <dd dir="ltr" className="font-numeric text-xs text-[#182230] truncate max-w-[260px]">
                    {topUp.referenceCode}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[#64748B]">وضعیت فعلی</dt>
                <dd>
                  <StatusBadge status={topUp.status} />
                </dd>
              </div>
              <div className="pt-3 border-t border-[#E3E8F0] flex items-center justify-between gap-3">
                <dt className="font-semibold text-[#182230]">مبلغ قابل پرداخت</dt>
                <dd>
                  <MoneyDisplay amount={topUp.amount} size="lg" tone="royal" />
                </dd>
              </div>
            </dl>
          )}

          {topUp?.status === 'PENDING' && paymentUrl ? (
            <div className="space-y-3">
              <button
                type="button"
                disabled={redirecting}
                onClick={handleGoToGateway}
                className="w-full h-11 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] disabled:opacity-70 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>
                  {redirecting
                    ? 'در حال انتقال به درگاه زیبال...'
                    : 'ورود به درگاه پرداخت آزمایشی زیبال'}
                </span>
              </button>

              <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] flex items-center gap-2">
                <code
                  dir="ltr"
                  className="flex-1 text-xs font-numeric text-[#64748B] truncate"
                >
                  {paymentUrl}
                </code>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="h-8 px-2.5 rounded-md bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>کپی</span>
                </button>
              </div>
            </div>
          ) : (
            <AuthAlert
              variant={topUp?.status === 'SUCCESS' ? 'success' : 'warning'}
              title={
                topUp?.status === 'SUCCESS'
                  ? 'این درخواست شارژ قبلاً پرداخت شده است'
                  : 'لینک پرداخت فعال در دسترس نیست'
              }
              message={
                topUp?.status === 'SUCCESS'
                  ? 'مبلغ این درخواست با موفقیت تأیید و به کیف پول شما واریز شده است.'
                  : 'برای پرداخت این مبلغ، می‌توانید جزئیات درخواست را بررسی کنید یا یک درخواست شارژ جدید ثبت نمایید.'
              }
            />
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <Link
              to={`/wallet/top-up/${topupId}`}
              className="h-10 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-sm font-medium text-[#182230] inline-flex items-center gap-1.5"
            >
              <Eye className="w-4 h-4 text-[#3867E8]" />
              <span>مشاهده جزئیات و تلاش‌های پرداخت</span>
            </Link>
            <Link
              to="/wallet/top-up"
              className="h-10 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-sm font-medium text-[#64748B] inline-flex items-center"
            >
              بازگشت به شارژ کیف پول
            </Link>
          </div>

          <div className="pt-4 border-t border-[#E3E8F0] space-y-2 text-xs text-[#64748B]">
            <p className="flex items-start gap-2 leading-relaxed">
              <Lock className="w-4 h-4 text-[#159B76] shrink-0 mt-0.5" />
              <span>
                پرداخت از طریق درگاه رسمی زیبال انجام می‌شود و پس از بازگشت، نتیجه تراکنش توسط سرور پیوند اعتبارسنجی می‌گردد.
              </span>
            </p>
            <p className="flex items-start gap-2 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#3867E8] shrink-0 mt-0.5" />
              <span>
                تا پیش از تأیید نهایی سرور، هیچ مبلغی به موجودی کیف پول اضافه نخواهد شد.
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
