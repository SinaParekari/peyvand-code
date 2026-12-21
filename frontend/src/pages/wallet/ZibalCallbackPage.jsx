import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  ShieldCheck,
  TestTube2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { walletApiService } from '../../services/walletApiService.js';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { authService } from '../../services/authService.js';

function translateCallbackMessage(rawMessage, isSuccess) {
  const msg = String(rawMessage || '').trim();
  const map = {
    'Payment successfully completed.':
      'پرداخت با موفقیت تأیید و مبلغ به کیف پول شما واریز شد.',
    'Payment was not successful.':
      'پرداخت در درگاه زیبال ناموفق بود یا تکمیل نشد.',
    'Gateway callback does not indicate success.':
      'پرداخت در درگاه زیبال تکمیل نشده یا لغو شده است.',
    'Payment verification could not be completed.':
      'تأیید تراکنش پرداخت با درگاه انجام نشد.',
    'Missing Zibal trackId.':
      'شناسه پیگیری درگاه زیبال (trackId) در درخواست موجود نیست.',
    'Invalid Zibal trackId.':
      'شناسه پیگیری درگاه زیبال (trackId) نامعتبر است.',
    'Payment attempt not found.':
      'رکورد تلاش پرداخت مرتبط با این شناسه یافت نشد.',
    'Payment is not pending.':
      'این تراکنش قبلاً پردازش شده یا در وضعیت در انتظار پرداخت قرار ندارد.',
  };

  if (map[msg]) return map[msg];
  if (msg) return msg;
  return isSuccess
    ? 'پرداخت با موفقیت تأیید و مبلغ به کیف پول شما واریز شد.'
    : 'پرداخت در درگاه زیبال تکمیل نشده یا تأیید نگردید.';
}

export default function ZibalCallbackPage() {
  const [searchParams] = useSearchParams();
  const { fetchWallet, fetchTransactions } = useMemberApp();
  const hasHandledRef = useRef(false);

  const verifiedParam = searchParams.get('verified') === '1';
  const trackId = searchParams.get('trackId') || '';
  const successParam = searchParams.get('success') || '';
  const statusParam = searchParams.get('status') || '';
  const orderId = searchParams.get('orderId') || '';
  const amountParam = searchParams.get('amount') || '';
  const messageParam = searchParams.get('message') || '';

  const [state, setState] = useState(() => {
    if (verifiedParam) {
      const ok = successParam === '1' || successParam.toLowerCase() === 'true';
      return {
        loading: false,
        success: ok,
        message: translateCallbackMessage(messageParam, ok),
      };
    }
    return {
      loading: true,
      success: false,
      message: 'در حال بررسی و تأیید نهایی تراکنش با درگاه زیبال...',
    };
  });

  useEffect(() => {
    if (hasHandledRef.current) return;
    hasHandledRef.current = true;

    const refreshMemberData = () => {
      if (authService.hasStoredSession()) {
        fetchWallet();
        fetchTransactions();
      }
    };

    // Preferred flow: Django already verified with Zibal and redirected here with verified=1.
    if (verifiedParam) {
      const ok = successParam === '1' || successParam.toLowerCase() === 'true';
      setState({
        loading: false,
        success: ok,
        message: translateCallbackMessage(messageParam, ok),
      });
      if (ok) {
        refreshMemberData();
      }
      return;
    }

    // Fallback flow: if Zibal redirects directly to React, trigger server verification.
    if (!trackId) {
      setState({
        loading: false,
        success: false,
        message: 'شناسه پیگیری درگاه زیبال (trackId) در آدرس بازگشت موجود نیست.',
      });
      return;
    }

    const queryParams = {};
    searchParams.forEach((value, key) => {
      queryParams[key] = value;
    });
    queryParams.format = 'json';

    walletApiService.verifyZibalCallback(queryParams).then((res) => {
      setState({
        loading: false,
        success: Boolean(res.success),
        message: translateCallbackMessage(res.message, Boolean(res.success)),
      });
      if (res.success) {
        refreshMemberData();
      }
    });
  }, [fetchTransactions, fetchWallet, messageParam, searchParams, successParam, trackId, verifiedParam]);

  const numericTopUpId = /^\d+$/.test(orderId) ? orderId : '';
  const parsedAmount = amountParam && !Number.isNaN(Number(amountParam)) ? Number(amountParam) : null;

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg bg-white border border-[#E3E8F0] rounded-2xl overflow-hidden shadow-xs">
        {/* Branded PEYVAND Header */}
        <div className="bg-[#152238] px-6 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-white p-1.5 flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/logo_f5146daa.svg"
                alt="لوگوی پیوند"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold">پیوند</span>
                <span className="text-[11px] font-medium text-[#19A995] ltr-inline">
                  PEYVAND
                </span>
              </div>
              <p className="text-[11px] text-[#AAB9D0]">یک شبکه، مدیریت شفاف</p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md bg-white/10 text-[#AAB9D0]">
            <TestTube2 className="w-3.5 h-3.5 text-[#19A995]" />
            <span>نتیجه پرداخت</span>
          </span>
        </div>

        {/* Verification Result Body */}
        <div className="p-6 sm:p-8 text-center space-y-5">
          {state.loading ? (
            <>
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#3867E8]/10 border border-[#3867E8]/20 text-[#3867E8] flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-lg font-bold text-[#182230]">
                  در حال تأیید پرداخت
                </h1>
                <p className="text-sm text-[#64748B] leading-relaxed">
                  {state.message}
                </p>
              </div>
            </>
          ) : state.success ? (
            <>
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#159B76]/12 border border-[#159B76]/25 text-[#159B76] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-bold text-[#182230]">
                  شارژ کیف پول با موفقیت انجام شد
                </h1>
                <p className="text-sm text-[#64748B] leading-relaxed">
                  {state.message}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#D9534F]/10 border border-[#D9534F]/25 text-[#D9534F] flex items-center justify-center">
                <XCircle className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-bold text-[#182230]">
                  پرداخت ناموفق یا لغو شد
                </h1>
                <p className="text-sm text-[#64748B] leading-relaxed">
                  {state.message}
                </p>
              </div>
            </>
          )}

          {/* Transaction Metadata */}
          {(parsedAmount !== null || trackId || orderId || statusParam) && (
            <dl className="rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] p-4 space-y-2.5 text-xs sm:text-sm text-start">
              {parsedAmount !== null && (
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E3E8F0]">
                  <dt className="text-[#64748B]">مبلغ تراکنش</dt>
                  <dd>
                    <MoneyDisplay
                      amount={parsedAmount}
                      size="md"
                      tone={state.success ? 'success' : 'default'}
                    />
                  </dd>
                </div>
              )}
              {trackId && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">کد پیگیری درگاه (Track ID)</dt>
                  <dd dir="ltr" className="font-numeric font-semibold text-[#182230]">
                    {trackId}
                  </dd>
                </div>
              )}
              {orderId && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">شناسه درخواست شارژ</dt>
                  <dd dir="ltr" className="font-numeric font-medium text-[#3867E8]">
                    #{orderId}
                  </dd>
                </div>
              )}
              {statusParam && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">کد وضعیت درگاه</dt>
                  <dd dir="ltr" className="font-numeric font-medium text-[#182230]">
                    {statusParam}
                  </dd>
                </div>
              )}
            </dl>
          )}

          {/* Actions */}
          {!state.loading && (
            <div className="space-y-2.5 pt-2">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <Link
                  to="/wallet"
                  className="flex-1 h-10 sm:h-11 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Wallet className="w-4 h-4 shrink-0" />
                  <span>مشاهده کیف پول</span>
                </Link>
                <Link
                  to="/wallet/top-up"
                  className="flex-1 h-10 sm:h-11 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-[#182230] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <CreditCard className="w-4 h-4 shrink-0 text-[#64748B]" />
                  <span>{state.success ? 'شارژ جدید' : 'تلاش مجدد'}</span>
                </Link>
              </div>

              {numericTopUpId && (
                <Link
                  to={`/wallet/top-up/${numericTopUpId}`}
                  className="inline-flex items-center justify-center text-xs font-medium text-[#3867E8] hover:underline pt-1"
                >
                  مشاهده جزئیات درخواست شارژ #{numericTopUpId}
                </Link>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-[#E3E8F0] flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#159B76] shrink-0" />
            <span>نتیجه تراکنش مستقیماً توسط سرور پیوند (PEYVAND) با درگاه زیبال تأیید شده است.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
