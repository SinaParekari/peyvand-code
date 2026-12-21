import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Hash,
  Info,
  Loader2,
  Lock,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  ShieldCheck,
  TestTube2,
  Truck,
  XCircle,
} from 'lucide-react';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { publicOrderPaymentService } from '../../services/publicOrderPaymentService.js';

const PAID_STATUSES = ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'];
const CLOSED_STATUSES = ['CANCELLED', 'FAILED'];

export default function PublicOrderPaymentPage() {
  const { token } = useParams();
  const navigate = useNavigate();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [payLoading, setPayLoading] = useState(false);
  const [payError, setPayError] = useState('');

  const loadOrder = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const result = await publicOrderPaymentService.getPublicOrder(token);
      if (!result.ok) {
        setErrorMessage(result.message || 'سفارش مورد نظر یافت نشد.');
        setOrder(null);
        return;
      }
      setOrder(result.order);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handlePayWithZibal = async () => {
    if (!order || order.status !== 'PENDING') return;
    setPayError('');
    setPayLoading(true);
    try {
      const result = await publicOrderPaymentService.initiatePublicOrderPayment(token, order);
      if (!result.ok || !result.paymentUrl) {
        setPayError(result.message || 'امکان شروع فرآیند پرداخت در درگاه زیبال وجود ندارد.');
        return;
      }

      if (result.isPreview && result.paymentUrl.startsWith('/')) {
        navigate(result.paymentUrl);
        return;
      }

      window.location.href = result.paymentUrl;
    } finally {
      setPayLoading(false);
    }
  };

  const isPaid = order && PAID_STATUSES.includes(order.status);
  const isClosed = order && CLOSED_STATUSES.includes(order.status);
  const canPay = order && order.status === 'PENDING';

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex flex-col">
      {/* Standalone Public Branded Header */}
      <header className="bg-[#152238] text-white border-b border-white/10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white p-1.5 flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/logo_f5146daa.svg"
                alt="لوگوی پیوند"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-base font-bold text-white">پیوند</span>
                <span className="text-[11px] font-medium text-[#19A995] ltr-inline">
                  PEYVAND
                </span>
              </div>
              <p className="text-[11px] text-[#AAB9D0] truncate">یک شبکه، مدیریت شفاف</p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 border border-white/15 text-xs text-white shrink-0">
            <Lock className="w-3.5 h-3.5 text-[#19A995]" />
            <span>پرداخت امن سفارش</span>
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        {loading ? (
          <div className="bg-white border border-[#E3E8F0] rounded-2xl p-10 text-center space-y-3">
            <Loader2 className="w-7 h-7 animate-spin text-[#3867E8] mx-auto" />
            <p className="text-sm text-[#64748B]">در حال دریافت اطلاعات سفارش...</p>
          </div>
        ) : errorMessage || !order ? (
          <div className="bg-white border border-[#E3E8F0] rounded-2xl p-8 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#D9534F]/10 border border-[#D9534F]/20 text-[#D9534F] flex items-center justify-center">
              <XCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-bold text-[#182230]">لینک پرداخت نامعتبر است</h1>
              <p className="text-sm text-[#64748B]">
                {errorMessage || 'سفارش مرتبط با این لینک یافت نشد یا منقضی شده است.'}
              </p>
            </div>
            <button
              type="button"
              onClick={loadOrder}
              className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تلاش مجدد</span>
            </button>
          </div>
        ) : (
          <>
            {order.isPreview && (
              <div className="rounded-xl bg-[#3867E8]/[0.07] border border-[#3867E8]/25 px-4 py-3 flex items-start gap-2.5 text-xs text-[#1E3A8A] leading-relaxed">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#3867E8]" />
                <span>
                  <strong>حالت پیش‌نمایش فرانت‌اند:</strong> اطلاعات این صفحه تا زمان راه‌اندازی اندپوینت عمومی سفارش در سرور به‌صورت نمایشی بارگذاری شده است. دکمه پرداخت نیز شما را به صفحه نتیجه آزمایشی هدایت می‌کند.
                </span>
              </div>
            )}

            {/* Top Order Header Card */}
            <section className="bg-white border border-[#E3E8F0] rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#64748B]">شماره سفارش</p>
                  <h1
                    dir="ltr"
                    className="mt-1 text-xl sm:text-2xl font-bold font-numeric text-[#182230]"
                  >
                    {order.orderNumber}
                  </h1>
                  <p className="text-xs text-[#64748B] font-numeric mt-1">
                    تاریخ ثبت: {order.createdAt}
                  </p>
                </div>
                <StatusBadge status={order.status} />
              </div>

              {isPaid && (
                <div className="rounded-xl bg-[#159B76]/10 border border-[#159B76]/25 p-4 flex items-start gap-3 text-sm text-[#0E7458]">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">این سفارش قبلاً پرداخت شده است</p>
                    <p className="text-xs leading-relaxed">
                      {order.paidAt ? `زمان پرداخت: ${order.paidAt}. ` : ''}
                      نیازی به پرداخت مجدد نیست. سفارش شما در حال پیگیری و ارسال توسط شرکت پیوند است.
                    </p>
                    {order.trackingCode && (
                      <p className="text-xs font-medium pt-1 flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5" />
                        <span>کد رهگیری مرسوله:</span>
                        <span dir="ltr" className="font-numeric font-bold">
                          {order.trackingCode}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              )}

              {isClosed && (
                <div className="rounded-xl bg-[#D9534F]/8 border border-[#D9534F]/25 p-4 flex items-start gap-3 text-sm text-[#B03430]">
                  <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {order.status === 'CANCELLED'
                        ? 'این سفارش لغو شده است'
                        : 'این سفارش ناموفق بوده است'}
                    </p>
                    <p className="text-xs leading-relaxed">
                      امکان پرداخت برای این لینک دیگر فعال نیست. در صورت نیاز لطفاً با فروشنده (معرف) خود هماهنگ نمایید.
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Recipient Details */}
            <section className="bg-white border border-[#E3E8F0] rounded-2xl p-6 space-y-3">
              <h2 className="text-sm font-semibold text-[#182230] pb-3 border-b border-[#E3E8F0]">
                مشخصات گیرنده و نشانی ارسال
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-xs text-[#64748B] block">نام گیرنده</span>
                  <span className="font-semibold text-[#182230]">{order.recipientName}</span>
                </div>
                <div>
                  <span className="text-xs text-[#64748B] flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-[#3867E8]" />
                    <span>شماره تماس</span>
                  </span>
                  <span dir="ltr" className="font-numeric font-medium text-[#182230]">
                    {order.recipientPhoneMasked}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-xs text-[#64748B] flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#19A995]" />
                    <span>نشانی تحویل</span>
                  </span>
                  <p className="text-[#182230] leading-relaxed mt-0.5">{order.shippingAddress}</p>
                </div>
                {order.shippingPostalCode && (
                  <div>
                    <span className="text-xs text-[#64748B] flex items-center gap-1">
                      <Hash className="w-3.5 h-3.5 text-[#64748B]" />
                      <span>کد پستی</span>
                    </span>
                    <span dir="ltr" className="font-numeric text-[#182230]">
                      {order.shippingPostalCode}
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Order Items (Customer-safe Retail Prices ONLY) */}
            <section className="bg-white border border-[#E3E8F0] rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E3E8F0] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#3867E8]" />
                  <h2 className="text-sm font-semibold text-[#182230]">اقلام سفارش</h2>
                </div>
                <span className="text-xs text-[#64748B] font-numeric">
                  {order.items.reduce((sum, item) => sum + item.quantity, 0)} عدد کالا
                </span>
              </div>

              <div className="divide-y divide-[#E3E8F0]">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="px-6 py-4 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#182230] truncate">{item.name}</p>
                      <p className="text-xs text-[#64748B] font-numeric mt-0.5">
                        {item.quantity} × {item.unitRetailPrice.toLocaleString('en-US')} تومان
                        {item.sku ? ` · ${item.sku}` : ''}
                      </p>
                    </div>
                    <MoneyDisplay amount={item.totalRetailPrice} size="sm" />
                  </div>
                ))}
              </div>
            </section>

            {/* Payment Summary & Zibal CTA */}
            <section className="bg-white border border-[#E3E8F0] rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E3E8F0]">
                <div>
                  <span className="text-xs text-[#64748B] block">مبلغ کل قابل پرداخت</span>
                  <div className="mt-1">
                    <MoneyDisplay amount={order.totalRetailPrice} size="2xl" tone="royal" />
                  </div>
                </div>

                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] text-xs font-medium text-[#152238]">
                  <TestTube2 className="w-4 h-4 text-[#19A995]" />
                  <span>درگاه آزمایشی زیبال (ZIBAL)</span>
                </div>
              </div>

              {payError && (
                <AuthAlert
                  variant="error"
                  title="خطا در انتقال به درگاه پرداخت"
                  message={payError}
                />
              )}

              {canPay && (
                <button
                  type="button"
                  disabled={payLoading}
                  onClick={handlePayWithZibal}
                  className="w-full h-12 rounded-xl bg-[#3867E8] hover:bg-[#2c55cc] disabled:opacity-65 text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {payLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                  ) : (
                    <CreditCard className="w-5 h-5 shrink-0" />
                  )}
                  <span>
                    {payLoading
                      ? 'در حال انتقال به درگاه پرداخت زیبال...'
                      : 'پرداخت آنلاین از طریق درگاه آزمایشی زیبال'}
                  </span>
                  {!payLoading && <ExternalLink className="w-4 h-4 shrink-0 opacity-85" />}
                </button>
              )}

              <div className="space-y-2 text-xs text-[#64748B] pt-1">
                <p className="flex items-start gap-2 leading-relaxed">
                  <ShieldCheck className="w-4 h-4 text-[#159B76] shrink-0 mt-0.5" />
                  <span>
                    پرداخت شما مستقیماً به حساب شرکت <strong>پیوند (PEYVAND)</strong> از طریق درگاه رسمی زیبال انجام می‌شود و نیازی به داشتن حساب کاربری در سامانه نیست.
                  </span>
                </p>
                <p className="flex items-start gap-2 leading-relaxed">
                  <Lock className="w-4 h-4 text-[#3867E8] shrink-0 mt-0.5" />
                  <span>
                    نتیجه تراکنش پس از بازگشت از درگاه به‌صورت خودکار توسط سرور تأیید و سفارش شما وارد فرآیند آماده‌سازی خواهد شد.
                  </span>
                </p>
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="py-5 text-center text-xs text-[#64748B] border-t border-[#E3E8F0] bg-white">
        © پیوند (PEYVAND) — صفحه پرداخت امن سفارش مشتریان
      </footer>
    </div>
  );
}
