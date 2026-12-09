import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Copy,
  ExternalLink,
  XCircle,
  CreditCard,
  ShieldAlert,
  MapPin,
  Phone,
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { EmptyState } from '../../components/common/FeedbackStates.jsx';
import { ConfirmationDialog, Modal } from '../../components/common/Modal.jsx';
import { OrderTimeline } from '../../components/orders/OrderWizardComponents.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatPhone } from '../../utils/formatters.js';

export default function OrderDetailPage() {
  const { orderId } = useParams();
  const { orders, cancelOrder } = useMemberApp();
  const { showToast } = useToast();

  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const order = orders.find((o) => o.id === orderId);

  if (!order) {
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

  const canCancel = order.status === 'PENDING';
  const hasPublicLink = order.paymentMethod === 'PUBLIC_MOCK_LINK' && Boolean(order.paymentLink);

  const handleCopyPaymentLink = async () => {
    if (!order.paymentLink) return;
    try {
      await navigator.clipboard.writeText(order.paymentLink);
      showToast({
        title: 'لینک پرداخت کپی شد',
        description: 'لینک پرداخت عمومی مشتری در حافظه کلیپ‌بورد ذخیره شد.',
        type: 'success',
      });
    } catch {
      showToast({ title: 'لینک پرداخت', description: order.paymentLink, type: 'info' });
    }
  };

  const handleConfirmCancel = () => {
    cancelOrder(order.id);
    setCancelDialogOpen(false);
    showToast({
      title: 'سفارش لغو شد',
      description: `سفارش ${order.id} پیش از تایید پرداخت لغو گردید.`,
      type: 'warning',
    });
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
        title={`سفارش ${order.id}`}
        subtitle={`تاریخ ثبت: ${order.createdAt} · مشتری: ${order.customerName}`}
        actions={
          <>
            {hasPublicLink && (
              <button
                type="button"
                onClick={handleCopyPaymentLink}
                className="h-10 px-4 rounded-lg bg-white border border-[#E3E8F0] text-[#152238] hover:bg-[#F5F7FB] text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Copy className="w-4 h-4 text-[#3867E8]" />
                <span>کپی لینک پرداخت</span>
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
                onClick={() => setCancelDialogOpen(true)}
                className="h-10 px-4 rounded-lg bg-[#D9534F] hover:bg-[#c4423e] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <XCircle className="w-4 h-4" />
                <span>لغو سفارش</span>
              </button>
            )}
          </>
        }
      />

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
        {/* Main Left/Start Column: Items & Financial Summary */}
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
                  {order.items.map((item, idx) => (
                    <tr key={`${item.productId}-${idx}`}>
                      <td className="px-4 py-3.5 font-medium text-[#182230]">{item.name}</td>
                      <td className="px-4 py-3.5 font-numeric">{item.quantity}</td>
                      <td className="px-4 py-3.5">
                        <MoneyDisplay amount={item.retailPrice} size="sm" />
                      </td>
                      <td className="px-4 py-3.5">
                        <MoneyDisplay amount={item.memberPrice} size="sm" tone="royal" />
                      </td>
                      <td className="px-4 py-3.5 font-numeric text-[#19A995]">
                        {item.bv * item.quantity}
                      </td>
                      <td className="px-4 py-3.5 text-end">
                        <MoneyDisplay amount={item.retailPrice * item.quantity} size="sm" />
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
            <p className="text-xs text-[#182230] flex items-start gap-2 leading-relaxed">
              <MapPin className="w-3.5 h-3.5 text-[#19A995] shrink-0 mt-0.5" />
              <span>{order.customerAddress}</span>
            </p>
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
        subtitle={`شماره سفارش: ${order.id}`}
      >
        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
            <span className="text-[#64748B]">روش پرداخت</span>
            <span className="font-medium text-[#182230]">
              {order.paymentMethod === 'WALLET' ? 'کیف پول عضو (WALLET)' : 'لینک پرداخت عمومی (PUBLIC_MOCK_LINK)'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
            <span className="text-[#64748B]">وضعیت پرداخت</span>
            <StatusBadge status={order.paymentStatus} />
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
            <span className="text-[#64748B]">کد پیگیری / مرجع پرداخت</span>
            <span className="font-numeric text-[#182230]" dir="ltr">
              {order.paymentReference || 'هنوز ثبت نشده'}
            </span>
          </div>
          {hasPublicLink && (
            <div className="pt-2 space-y-2">
              <span className="text-xs text-[#64748B] block">لینک پرداخت عمومی مشتری</span>
              <div className="flex items-center gap-2">
                <code
                  dir="ltr"
                  className="flex-1 px-3 py-2 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] text-xs font-numeric text-[#182230] truncate"
                >
                  {order.paymentLink}
                </code>
                <button
                  type="button"
                  onClick={handleCopyPaymentLink}
                  className="h-9 px-3 rounded-lg bg-[#3867E8] text-white text-xs font-medium inline-flex items-center gap-1 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>کپی</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmationDialog
        open={cancelDialogOpen}
        onClose={() => setCancelDialogOpen(false)}
        onConfirm={handleConfirmCancel}
        title="لغو سفارش در انتظار پرداخت"
        description={`آیا از لغو سفارش ${order.id} برای مشتری ${order.customerName} اطمینان دارید؟ پس از لغو، لینک پرداخت این سفارش غیرفعال خواهد شد.`}
        confirmLabel="لغو سفارش"
        cancelLabel="انصراف"
        variant="danger"
      />
    </div>
  );
}
