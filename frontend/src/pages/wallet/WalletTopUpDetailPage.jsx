import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  Hash,
  RefreshCw,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { EmptyState, LoadingState } from '../../components/common/FeedbackStates.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { walletApiService } from '../../services/walletApiService.js';

export default function WalletTopUpDetailPage() {
  const { topupId } = useParams();

  const [topUp, setTopUp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setErrorMessage('');
    try {
      const result = await walletApiService.getTopUpDetail(topupId);
      if (!result.ok) {
        if (result.status === 404) {
          setNotFound(true);
        } else {
          setErrorMessage(result.message || 'خطا در دریافت جزئیات درخواست شارژ.');
        }
        setTopUp(null);
        return;
      }
      setTopUp(result.topUp);
    } finally {
      setLoading(false);
    }
  }, [topupId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Link
          to="/wallet/top-up"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#3867E8]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به شارژ کیف پول</span>
        </Link>
        <LoadingState rows={5} />
      </div>
    );
  }

  if (notFound) {
    return (
      <EmptyState
        title="درخواست شارژ یافت نشد"
        description="ممکن است شناسه درخواست نادرست باشد یا به کیف پول شما تعلق نداشته باشد."
        action={
          <Link
            to="/wallet/top-up"
            className="h-9 px-4 rounded-lg bg-[#3867E8] text-white text-xs font-medium inline-flex items-center"
          >
            بازگشت به شارژ کیف پول
          </Link>
        }
      />
    );
  }

  if (errorMessage || !topUp) {
    return (
      <div className="space-y-4">
        <Link
          to="/wallet/top-up"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#3867E8]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به شارژ کیف پول</span>
        </Link>
        <AuthAlert
          variant="error"
          title="خطا در دریافت جزئیات شارژ"
          message={errorMessage || 'اطلاعات درخواست شارژ در دسترس نیست.'}
        />
        <button
          type="button"
          onClick={loadDetail}
          className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>تلاش مجدد</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/wallet/top-up"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#3867E8]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به شارژ کیف پول</span>
        </Link>

        <button
          type="button"
          onClick={loadDetail}
          className="h-9 px-3.5 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#64748B]" />
          <span>به‌روزرسانی وضعیت</span>
        </button>
      </div>

      <PageHeader
        title={`درخواست شارژ #${topUp.id}`}
        subtitle={`کد مرجع: ${topUp.referenceCode}`}
        actions={
          <>
            <Link
              to="/wallet"
              className="h-10 px-4 rounded-lg bg-white border border-[#E3E8F0] text-[#152238] hover:bg-[#F5F7FB] text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Wallet className="w-4 h-4 text-[#19A995]" />
              <span>مشاهده کیف پول</span>
            </Link>
            <Link
              to="/wallet/top-up"
              className="h-10 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <CreditCard className="w-4 h-4" />
              <span>شارژ جدید</span>
            </Link>
          </>
        }
      />

      {/* Summary Cards */}
      <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div>
          <span className="text-xs text-[#64748B] block mb-1.5">مبلغ شارژ</span>
          <MoneyDisplay amount={topUp.amount} size="lg" />
        </div>
        <div>
          <span className="text-xs text-[#64748B] block mb-1.5">وضعیت درخواست</span>
          <StatusBadge status={topUp.status} />
        </div>
        <div>
          <span className="text-xs text-[#64748B] flex items-center gap-1 mb-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>تاریخ ایجاد</span>
          </span>
          <span className="font-numeric text-sm font-medium text-[#182230]">
            {topUp.createdAt}
          </span>
        </div>
        <div>
          <span className="text-xs text-[#64748B] flex items-center gap-1 mb-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>تاریخ پرداخت</span>
          </span>
          <span className="font-numeric text-sm font-medium text-[#182230]">
            {topUp.paidAt || 'در انتظار پرداخت'}
          </span>
        </div>
      </div>

      {/* Reference Code Box */}
      <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm text-[#64748B]">
          <Hash className="w-4 h-4 text-[#3867E8] shrink-0" />
          <span>کد مرجع یکتا (Reference Code)</span>
        </div>
        <code
          dir="ltr"
          className="px-3 py-1.5 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] text-xs font-numeric font-medium text-[#182230] break-all"
        >
          {topUp.referenceCode}
        </code>
      </div>

      {/* Payment Attempts History */}
      <section className="bg-white border border-[#E3E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E3E8F0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#3867E8]" />
            <h2 className="text-sm font-semibold text-[#182230]">
              تلاش‌های پرداخت ثبت‌شده در درگاه
            </h2>
          </div>
          <span className="text-xs text-[#64748B] font-numeric">
            {topUp.payments.length} تلاش
          </span>
        </div>

        {topUp.payments.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            هنوز تلاش پرداختی برای این درخواست ثبت نشده است.
          </div>
        ) : (
          <div className="divide-y divide-[#E3E8F0]">
            {topUp.payments.map((att) => (
              <div key={att.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        att.status === 'SUCCESS'
                          ? 'bg-[#159B76]/12 text-[#159B76]'
                          : att.status === 'FAILED' || att.status === 'CANCELLED'
                            ? 'bg-[#D9534F]/10 text-[#D9534F]'
                            : 'bg-[#E6A23C]/12 text-[#A56A0F]'
                      }`}
                    >
                      {att.status === 'SUCCESS' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : att.status === 'FAILED' || att.status === 'CANCELLED' ? (
                        <XCircle className="w-4 h-4" />
                      ) : (
                        <CreditCard className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#182230]">
                        تلاش پرداخت #{att.id}{' '}
                        <span className="text-xs font-normal text-[#64748B] ltr-inline">
                          ({att.provider})
                        </span>
                      </p>
                      <p className="text-xs text-[#64748B] font-numeric mt-0.5">
                        ایجاد: {att.createdAt}
                        {att.paidAt ? ` · پرداخت: ${att.paidAt}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <MoneyDisplay amount={att.amount} size="sm" />
                    <StatusBadge status={att.status} />
                  </div>
                </div>

                {(att.failureReasonCode || att.failureReasonMessage) && (
                  <div className="rounded-lg bg-[#D9534F]/[0.06] border border-[#D9534F]/20 px-3.5 py-2.5 text-xs text-[#991B1B] leading-relaxed">
                    {att.failureReasonCode && (
                      <span className="font-semibold ltr-inline me-2">
                        [{att.failureReasonCode}]
                      </span>
                    )}
                    <span>{att.failureReasonMessage || 'تراکنش ناموفق بود.'}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="bg-white border border-[#E3E8F0] rounded-xl p-4 flex items-start gap-2.5 text-xs text-[#64748B] leading-relaxed">
        <ShieldCheck className="w-4 h-4 text-[#159B76] shrink-0 mt-0.5" />
        <span>
          مبلغ شارژ صرفاً پس از تأیید مستقیم تراکنش توسط سرور پیوند با درگاه پرداخت زیبال به موجودی کیف پول اضافه می‌شود.
        </span>
      </div>
    </div>
  );
}
