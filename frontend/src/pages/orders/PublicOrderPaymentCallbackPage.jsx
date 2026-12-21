import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Printer,
  ShieldCheck,
  TestTube2,
  XCircle,
} from 'lucide-react';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { publicOrderPaymentService } from '../../services/publicOrderPaymentService.js';

function translateMessage(rawMessage, isSuccess) {
  const msg = String(rawMessage || '').trim();
  const map = {
    'Payment successfully completed.':
      'پرداخت سفارش شما با موفقیت انجام و تأیید شد. سفارش به‌زودی آماده و ارسال خواهد شد.',
    'Payment was not successful.':
      'پرداخت در درگاه زیبال ناموفق بود یا تکمیل نشد.',
    'Gateway callback does not indicate success.':
      'پرداخت در درگاه زیبال لغو شده یا تکمیل نشده است.',
    'Missing Zibal trackId.':
      'شناسه پیگیری درگاه زیبال (trackId) در آدرس بازگشت موجود نیست.',
  };

  if (map[msg]) return map[msg];
  if (msg) return msg;
  return isSuccess
    ? 'پرداخت سفارش شما با موفقیت انجام و تأیید شد.'
    : 'پرداخت ناموفق بود یا توسط کاربر لغو شد.';
}

export default function PublicOrderPaymentCallbackPage() {
  const { token } = useParams();
  const [searchParams] = useSearchParams();
  const hasVerifiedRef = useRef(false);

  const verifiedParam = searchParams.get('verified') === '1';
  const previewParam = searchParams.get('preview') === '1';
  const trackId = searchParams.get('trackId') || '';
  const successParam = searchParams.get('success') || '';
  const statusParam = searchParams.get('status') || '';
  const orderNumber = searchParams.get('orderNumber') || searchParams.get('orderId') || '';
  const amountParam = searchParams.get('amount') || '';
  const messageParam = searchParams.get('message') || '';

  const [state, setState] = useState(() => {
    if (verifiedParam) {
      const ok = successParam === '1' || successParam.toLowerCase() === 'true';
      return {
        loading: false,
        success: ok,
        message: translateMessage(messageParam, ok),
      };
    }
    return {
      loading: true,
      success: false,
      message: 'در حال بررسی و تأیید نهایی پرداخت سفارش با درگاه زیبال...',
    };
  });

  useEffect(() => {
    if (hasVerifiedRef.current) return;
    hasVerifiedRef.current = true;

    if (verifiedParam) {
      return;
    }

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

    publicOrderPaymentService.verifyPublicOrderCallback(queryParams).then((res) => {
      setState({
        loading: false,
        success: Boolean(res.success),
        message: translateMessage(res.message, Boolean(res.success)),
      });
    });
  }, [searchParams, trackId, verifiedParam]);

  const parsedAmount =
    amountParam && !Number.isNaN(Number(amountParam)) ? Number(amountParam) : null;
  const orderPayRoute = token ? `/pay/${encodeURIComponent(token)}` : null;

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg bg-white border border-[#E3E8F0] rounded-2xl overflow-hidden shadow-xs">
        {/* Branded Header */}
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
              <p className="text-[11px] text-[#AAB9D0]">رسید پرداخت سفارش</p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md bg-white/10 text-[#AAB9D0]">
            <TestTube2 className="w-3.5 h-3.5 text-[#19A995]" />
            <span>{previewParam ? 'پیش‌نمایش' : 'ZIBAL'}</span>
          </span>
        </div>

        {/* Result Body */}
        <div className="p-6 sm:p-8 text-center space-y-5">
          {state.loading ? (
            <>
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#3867E8]/10 border border-[#3867E8]/20 text-[#3867E8] flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-lg font-bold text-[#182230]">در حال تأیید پرداخت</h1>
                <p className="text-sm text-[#64748B] leading-relaxed">{state.message}</p>
              </div>
            </>
          ) : state.success ? (
            <>
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#159B76]/12 border border-[#159B76]/25 text-[#159B76] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-bold text-[#182230]">
                  پرداخت سفارش با موفقیت انجام شد
                </h1>
                <p className="text-sm text-[#64748B] leading-relaxed">{state.message}</p>
              </div>
            </>
          ) : (
            <>
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#D9534F]/10 border border-[#D9534F]/25 text-[#D9534F] flex items-center justify-center">
                <XCircle className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-bold text-[#182230]">
                  پرداخت سفارش ناموفق یا لغو شد
                </h1>
                <p className="text-sm text-[#64748B] leading-relaxed">{state.message}</p>
              </div>
            </>
          )}

          {/* Receipt Metadata */}
          {(parsedAmount !== null || trackId || orderNumber || statusParam) && (
            <dl className="rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] p-4 space-y-2.5 text-xs sm:text-sm text-start">
              {orderNumber && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">شماره سفارش</dt>
                  <dd dir="ltr" className="font-numeric font-semibold text-[#3867E8]">
                    {orderNumber}
                  </dd>
                </div>
              )}
              {parsedAmount !== null && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#64748B]">مبلغ پرداخت‌شده</dt>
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

          {!state.loading && (
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              {orderPayRoute && (
                <Link
                  to={orderPayRoute}
                  className="flex-1 h-10 sm:h-11 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <ArrowRight className="w-4 h-4 shrink-0" />
                  <span>{state.success ? 'بازگشت به جزئیات سفارش' : 'تلاش مجدد برای پرداخت'}</span>
                </Link>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 h-10 sm:h-11 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-[#182230] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap print:hidden"
              >
                <Printer className="w-4 h-4 shrink-0 text-[#64748B]" />
                <span>چاپ رسید</span>
              </button>
            </div>
          )}

          <div className="pt-4 border-t border-[#E3E8F0] flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#159B76] shrink-0" />
            <span>رسید رسمی پرداخت سفارش در پلتفرم پیوند (PEYVAND)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
