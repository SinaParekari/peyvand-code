import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Hash,
  Link2,
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  Share2,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { EmptyState, LoadingState } from '../../components/common/FeedbackStates.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { FormTextarea } from '../../components/forms/FormControls.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { OrderTimeline } from '../../components/orders/OrderWizardComponents.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { orderApiService } from '../../services/orderApiService.js';
import { formatPhone } from '../../utils/formatters.js';

const CANCELLABLE_STATUSES = ['PENDING', 'PAID', 'PROCESSING'];

export default function OrderDetailPage() {
  const { orderId } = useParams();
  const { cancelOrder } = useMemberApp();
  const { showToast } = useToast();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setErrorMessage('');
    try {
      const result = await orderApiService.getOrderDetail(orderId);
      if (!result.ok) {
        if (result.status === 404) {
          setNotFound(true);
        } else {
          setErrorMessage(result.message || 'خطا در دریافت جزئیات سفارش.');
        }
        setOrder(null);
        return;
      }
      setOrder(result.order);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#3867E8]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به فهرست سفارش‌ها</span>
        </Link>
        <LoadingState rows={6} />
      </div>
    );
  }

  if (notFound) {
    return (
      <EmptyState
        title="سفارش مورد نظر یافت نشد"
        description="شماره سفارش معتبر نیست یا متعلق به حساب شما نمی‌باشد."
        action={
          <Link
            to="/orders"
            className="h-9 px-4 rounded-lg bg-[#3867E8] text-white text-xs font-medium inline-flex items-center"
          >
            بازگشت به فهرست سفارش‌ها
          </Link>
        }
      />
    );
  }

  if (errorMessage || !order) {
    return (
      <div className="space-y-4">
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#3867E8]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به فهرست سفارش‌ها</span>
        </Link>
        <AuthAlert
          variant="error"
          title="خطا در دریافت جزئیات سفارش"
          message={errorMessage || 'اطلاعات سفارش در دسترس نیست.'}
        />
        <button
          type="button"
          onClick={loadOrder}
          className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>تلاش مجدد</span>
        </button>
      </div>
    );
  }

  const canCancel = CANCELLABLE_STATUSES.includes(order.status);
  const isMockLinkOrder = order.paymentMethod === 'PUBLIC_MOCK_LINK';
  const isPreviewLink = isMockLinkOrder && !order.paymentLink;
  const paymentLink = isMockLinkOrder
    ? order.paymentLink || `${window.location.origin}/pay/order-${order.id}`
    : '';
  const paymentPath = isMockLinkOrder
    ? order.publicPaymentToken
      ? `/pay/${order.publicPaymentToken}`
      : `/pay/order-${order.id}`
    : '';
  const isPaymentLinkActive = isMockLinkOrder && order.status === 'PENDING';

  const handleCopyPaymentLink = async () => {
    if (!paymentLink) return;
    try {
      await navigator.clipboard.writeText(paymentLink);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
      showToast({
        title: 'لینک پرداخت کپی شد',
        description: 'می‌توانید این لینک را برای مشتری ارسال کنید.',
        type: 'success',
      });
    } catch {
      showToast({
        title: 'لینک پرداخت مشتری',
        description: paymentLink,
        type: 'info',
      });
    }
  };

  const handleSharePaymentLink = async () => {
    if (!paymentLink) return;
    const shareText = `سلام ${order.customerName} عزیز،\nلینک پرداخت سفارش ${order.orderNumber} به مبلغ ${order.totalRetailPrice.toLocaleString('en-US')} تومان در پیوند:\n${paymentLink}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `پرداخت سفارش ${order.orderNumber}`,
          text: shareText,
          url: paymentLink,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      showToast({
        title: 'متن و لینک پرداخت کپی شد',
        description: 'پیام آماده ارسال برای مشتری در کلیپ‌بورد ذخیره گردید.',
        type: 'success',
      });
    } catch {
      showToast({
        title: 'پیام آماده ارسال',
        description: paymentLink,
        type: 'info',
      });
    }
  };

  const handleOpenCancel = () => {
    setCancelReason('');
    setCancelError('');
    setCancelModalOpen(true);
  };

  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    const trimmed = cancelReason.trim();
    if (!trimmed) {
      setCancelError('وارد کردن دلیل لغو سفارش الزامی است.');
      return;
    }

    setCancelError('');
    setCancelSubmitting(true);
    try {
      const result = await cancelOrder(order.id, trimmed);
      if (!result.ok) {
        setCancelError(result.fieldErrors?.reason || result.message);
        return;
      }

      setOrder(result.order);
      setCancelModalOpen(false);
      setCancelReason('');
      showToast({
        title: 'سفارش لغو شد',
        description: `سفارش ${order.orderNumber} با موفقیت لغو گردید.`,
        type: 'warning',
      });
    } finally {
      setCancelSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#3867E8]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به فهرست سفارش‌ها</span>
        </Link>
      </div>

      <PageHeader
        title={`سفارش ${order.orderNumber}`}
        subtitle={`تاریخ ثبت: ${order.createdAt} · مشتری: ${order.customerName}`}
        actions={
          <>
            {isMockLinkOrder && (
              <button
                type="button"
                onClick={handleCopyPaymentLink}
                className="h-10 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                {linkCopied ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <Copy className="w-4 h-4 shrink-0" />
                )}
                <span>{linkCopied ? 'لینک کپی شد' : 'کپی لینک پرداخت'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setPaymentModalOpen(true)}
              className="h-10 px-4 rounded-lg bg-white border border-[#E3E8F0] text-[#152238] hover:bg-[#F5F7FB] text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <CreditCard className="w-4 h-4 text-[#19A995]" />
              <span>جزئیات پرداخت</span>
            </button>
            {canCancel && (
              <button
                type="button"
                onClick={handleOpenCancel}
                className="h-10 px-4 rounded-lg bg-[#D9534F] hover:bg-[#c4423e] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <XCircle className="w-4 h-4" />
                <span>لغو سفارش</span>
              </button>
            )}
          </>
        }
      />

      {/* Public Customer Payment Link Card (shown when payment method is PUBLIC_MOCK_LINK) */}
      {isMockLinkOrder && (
        <section className="bg-white border border-[#3867E8]/25 rounded-xl p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#3867E8]/10 text-[#3867E8] flex items-center justify-center shrink-0">
                <Link2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#182230]">
                  لینک پرداخت اختصاصی مشتری
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {isPaymentLinkActive
                    ? 'این لینک را برای مشتری ارسال کنید تا مبلغ خرده‌فروشی سفارش را مستقیماً پرداخت کند.'
                    : order.status === 'CANCELLED' || order.status === 'FAILED'
                      ? 'این سفارش بسته شده است و لینک پرداخت آن غیرفعال خواهد بود.'
                      : 'این سفارش قبلاً پرداخت شده و لینک آن صرفاً جهت مشاهده رسید مشتری است.'}
                </p>
              </div>
            </div>
            <StatusBadge
              status={isPaymentLinkActive ? 'AWAITING_PAYMENT' : order.status}
              customLabel={
                isPaymentLinkActive
                  ? 'فعال و آماده ارسال'
                  : order.status === 'CANCELLED' || order.status === 'FAILED'
                    ? 'غیرفعال'
                    : 'پرداخت‌شده'
              }
            />
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <input
              type="text"
              readOnly
              dir="ltr"
              value={paymentLink}
              onFocus={(e) => e.target.select()}
              aria-label="لینک پرداخت عمومی مشتری"
              className="flex-1 h-10 px-3.5 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] text-xs font-numeric text-[#182230] focus:outline-none focus:border-[#3867E8]"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyPaymentLink}
                className="flex-1 sm:flex-initial h-10 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {linkCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{linkCopied ? 'کپی شد' : 'کپی لینک'}</span>
              </button>
              <button
                type="button"
                onClick={handleSharePaymentLink}
                className="flex-1 sm:flex-initial h-10 px-3.5 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-[#182230] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5 text-[#19A995]" />
                <span>ارسال</span>
              </button>
              <Link
                to={paymentPath}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-3.5 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-[#182230] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                title="باز کردن صفحه پرداخت مشتری در تب جدید"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#3867E8]" />
                <span className="hidden sm:inline">مشاهده</span>
              </Link>
            </div>
          </div>

          {isPreviewLink && (
            <p className="text-[11px] text-[#64748B] leading-relaxed">
              توجه: سرور هنوز فیلد <code className="ltr-inline">public_payment_token</code> را در پاسخ جزئیات سفارش برنگردانده است؛ این لینک فعلاً برای پیش‌نمایش رابط کاربری ساخته شده و پس از افزودن توکن توسط بک‌اند به‌صورت خودکار با لینک واقعی جایگزین می‌شود.
            </p>
          )}
        </section>
      )}

      {/* Order Top Metadata Strip */}
      <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <span className="text-xs text-[#64748B] block mb-1.5">وضعیت سفارش</span>
          <StatusBadge status={order.status} />
        </div>
        <div>
          <span className="text-xs text-[#64748B] block mb-1.5">وضعیت پرداخت</span>
          <StatusBadge status={order.paymentStatus} />
        </div>
        <div>
          <span className="text-xs text-[#64748B] block mb-1.5">روش پرداخت</span>
          <span className="text-sm font-semibold text-[#182230]">
            {order.paymentMethod === 'WALLET'
              ? 'کیف پول عضو (WALLET)'
              : 'لینک پرداخت عمومی (PUBLIC_MOCK_LINK)'}
          </span>
        </div>
        <div>
          <span className="text-xs text-[#64748B] block mb-1.5">وضعیت تسویه سود خرده‌فروشی</span>
          <StatusBadge status={order.profitSettlementStatus} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Column: Items & Financial Summary */}
        <div className="lg:col-span-8 space-y-6">
          {/* Items Table */}
          <div className="bg-white border border-[#E3E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E3E8F0] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#182230]">اقلام سفارش</h2>
              <span className="text-xs text-[#64748B] font-numeric">
                مجموع BV: <strong className="text-[#19A995]">{order.totalBv} BV</strong>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="bg-[#F5F7FB] border-b border-[#E3E8F0] text-xs text-[#64748B]">
                    <th className="px-4 py-3 text-start font-semibold">نام محصول</th>
                    <th className="px-4 py-3 text-start font-semibold">تعداد</th>
                    <th className="px-4 py-3 text-start font-semibold">قیمت خرده‌فروشی</th>
                    <th className="px-4 py-3 text-start font-semibold">قیمت عضو</th>
                    <th className="px-4 py-3 text-start font-semibold">BV</th>
                    <th className="px-4 py-3 text-end font-semibold">جمع خرده‌فروشی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E8F0] text-sm">
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#182230]">{item.name}</p>
                        {item.sku && (
                          <p className="text-[11px] text-[#64748B] font-numeric mt-0.5" dir="ltr">
                            {item.sku}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-numeric">{item.quantity}</td>
                      <td className="px-4 py-3.5">
                        <MoneyDisplay amount={item.retailPrice} size="sm" />
                      </td>
                      <td className="px-4 py-3.5">
                        <MoneyDisplay amount={item.memberPrice} size="sm" tone="royal" />
                      </td>
                      <td className="px-4 py-3.5 font-numeric text-[#19A995]">
                        {item.totalBv}
                      </td>
                      <td className="px-4 py-3.5 text-end">
                        <MoneyDisplay amount={item.totalRetailPrice} size="sm" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Financial Summary */}
          <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#182230] pb-3 border-b border-[#E3E8F0]">
              خلاصه مالی سفارش
            </h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">مجموع قیمت خرده‌فروشی (مبلغ مشتری)</span>
                <MoneyDisplay amount={order.totalRetailPrice} size="md" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">مجموع قیمت عضو (سهم شرکت)</span>
                <MoneyDisplay amount={order.totalMemberPrice} size="md" tone="royal" />
              </div>
              <div className="flex items-center justify-between pt-2.5 border-t border-[#E3E8F0]">
                <span className="font-medium text-[#182230]">سود خرده‌فروشی</span>
                <MoneyDisplay amount={order.retailProfit} size="md" tone="success" />
              </div>
              <div className="pt-2 text-xs text-[#64748B] bg-[#F5F7FB] border border-[#E3E8F0] rounded-lg p-3 leading-relaxed">
                {order.paymentMethod === 'WALLET'
                  ? 'پرداخت این سفارش از طریق کیف پول عضو (قیمت عضو) ثبت شده است؛ سود خرده‌فروشی خارج از سامانه با مشتری تسویه شده و مجدداً به کیف پول واریز نمی‌شود.'
                  : 'مشتری مبلغ خرده‌فروشی را از طریق لینک پرداخت به شرکت واریز می‌کند و سود خرده‌فروشی صرفاً پس از تحویل موفق سفارش به کیف پول عضو واریز خواهد شد.'}
              </div>
            </div>
          </div>

          {/* Customer Info */}
          <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#E3E8F0]">
              <h2 className="text-sm font-semibold text-[#182230]">مشخصات گیرنده (مشتری)</h2>
              <Link
                to={`/customers/${order.customerId}`}
                className="text-xs font-medium text-[#3867E8] hover:underline"
              >
                مشاهده پرونده مشتری
              </Link>
            </div>
            <p className="text-sm font-semibold text-[#182230]">{order.customerName}</p>
            <p className="text-xs text-[#64748B] flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-[#3867E8]" />
              <span className="font-numeric" dir="ltr">
                {formatPhone(order.customerPhone)}
              </span>
            </p>
            {order.shippingPostalCode && (
              <p className="text-xs text-[#64748B] flex items-center gap-2">
                <Hash className="w-3.5 h-3.5 text-[#64748B]" />
                <span>
                  کد پستی:{' '}
                  <span className="font-numeric text-[#182230]" dir="ltr">
                    {order.shippingPostalCode}
                  </span>
                </span>
              </p>
            )}
            <p className="text-xs text-[#182230] flex items-start gap-2 leading-relaxed">
              <MapPin className="w-3.5 h-3.5 text-[#19A995] shrink-0 mt-0.5" />
              <span>{order.customerAddress}</span>
            </p>
            {order.trackingCode && (
              <p className="text-xs text-[#64748B] flex items-center gap-2 pt-2 border-t border-[#E3E8F0]">
                <Truck className="w-3.5 h-3.5 text-[#19A995]" />
                <span>
                  کد رهگیری مرسوله:{' '}
                  <span className="font-numeric font-semibold text-[#182230]" dir="ltr">
                    {order.trackingCode}
                  </span>
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Side Column: Timeline & Rule Note */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-[#E3E8F0] rounded-xl p-5">
            <h2 className="text-sm font-semibold text-[#182230] pb-4 mb-4 border-b border-[#E3E8F0]">
              زمان‌بندی وضعیت سفارش
            </h2>
            <OrderTimeline timeline={order.timeline} />
          </div>

          <div className="bg-white border border-[#E3E8F0] rounded-xl p-4 flex items-start gap-2.5 text-xs text-[#64748B] leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-[#3867E8] shrink-0 mt-0.5" />
            <span>
              تغییر وضعیت مراحل پرداخت، آماده‌سازی و ارسال صرفاً توسط سامانه و تیم عملیات شرکت پیوند انجام می‌شود و عضو امکان تغییر دستی وضعیت سفارش را ندارد.
            </span>
          </div>
        </div>
      </div>

      {/* Payment Details Modal */}
      <Modal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        title="جزئیات پرداخت سفارش"
        subtitle={`شماره سفارش: ${order.orderNumber}`}
      >
        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
            <span className="text-[#64748B]">روش پرداخت</span>
            <span className="font-medium text-[#182230]">
              {order.paymentMethod === 'WALLET'
                ? 'کیف پول عضو (WALLET)'
                : 'لینک پرداخت عمومی (PUBLIC_MOCK_LINK)'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
            <span className="text-[#64748B]">وضعیت پرداخت</span>
            <StatusBadge status={order.paymentStatus} />
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
            <span className="text-[#64748B]">تسویه سود خرده‌فروشی</span>
            <StatusBadge status={order.profitSettlementStatus} />
          </div>
          <div className="flex items-center justify-between py-2">
            <span className="text-[#64748B]">تاریخ پرداخت</span>
            <span className="font-numeric text-[#182230]">
              {order.paidAt || 'هنوز پرداخت نشده'}
            </span>
          </div>
          {isMockLinkOrder && (
            <div className="pt-3 border-t border-[#E3E8F0] space-y-2">
              <span className="text-xs text-[#64748B] block">لینک پرداخت عمومی مشتری</span>
              <div className="flex items-center gap-2">
                <code
                  dir="ltr"
                  className="flex-1 px-3 py-2 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] text-xs font-numeric text-[#182230] truncate"
                >
                  {paymentLink}
                </code>
                <button
                  type="button"
                  onClick={handleCopyPaymentLink}
                  className="h-9 px-3 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-xs font-medium inline-flex items-center gap-1 shrink-0"
                >
                  {linkCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{linkCopied ? 'کپی شد' : 'کپی'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Cancel Order Modal (requires reason per DRF OrderCancelSerializer) */}
      <Modal
        open={cancelModalOpen}
        onClose={cancelSubmitting ? () => {} : () => setCancelModalOpen(false)}
        title="لغو سفارش"
        subtitle={`سفارش ${order.orderNumber} · مشتری: ${order.customerName}`}
        footer={
          <>
            <button
              type="button"
              disabled={cancelSubmitting}
              onClick={() => setCancelModalOpen(false)}
              className="h-10 px-4 rounded-lg bg-white border border-[#E3E8F0] text-[#152238] hover:bg-[#F5F7FB] disabled:opacity-60 text-sm font-medium transition-colors"
            >
              انصراف
            </button>
            <button
              type="submit"
              form="cancel-order-form"
              disabled={cancelSubmitting}
              className="h-10 px-5 rounded-lg bg-[#D9534F] hover:bg-[#c4423e] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
            >
              {cancelSubmitting && (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              )}
              <span>{cancelSubmitting ? 'در حال لغو...' : 'تأیید لغو سفارش'}</span>
            </button>
          </>
        }
      >
        <form id="cancel-order-form" onSubmit={handleConfirmCancel} className="space-y-4" noValidate>
          <p className="text-sm text-[#64748B] leading-relaxed">
            لطفاً دلیل لغو این سفارش را وارد کنید. این مورد در تاریخچه وضعیت سفارش ثبت خواهد شد.
          </p>
          <FormTextarea
            id="cancel-order-reason"
            name="reason"
            label="دلیل لغو سفارش"
            required
            rows={3}
            maxLength={500}
            value={cancelReason}
            onChange={(e) => {
              setCancelReason(e.target.value);
              if (cancelError) setCancelError('');
            }}
            error={cancelError}
            disabled={cancelSubmitting}
            placeholder="مثال: مشتری از خرید منصرف شد."
          />
        </form>
      </Modal>
    </div>
  );
}
