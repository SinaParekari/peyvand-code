import React from 'react';
import { Check, Minus, Plus, Trash2, Package } from 'lucide-react';
import { MoneyDisplay } from '../common/MoneyDisplay.jsx';
import { ActivityTimeline } from '../common/FeedbackStates.jsx';
import { calculateOrderTotals } from '../../utils/orderMath.js';

export function OrderStepper({ steps, currentStep, onStepClick }) {
  return (
    <nav aria-label="مراحل ثبت سفارش" className="bg-white border border-[#E3E8F0] rounded-xl p-4 sm:p-5">
      <ol className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {steps.map((step, index) => {
          const stepNum = index + 1;
          const isCompleted = stepNum < currentStep;
          const isCurrent = stepNum === currentStep;
          const canJump = stepNum < currentStep;

          return (
            <li key={step.id} className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={!canJump}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => canJump && onStepClick?.(stepNum)}
                className={`flex items-center gap-2.5 text-start w-full p-2 rounded-lg transition-colors ${
                  isCurrent
                    ? 'bg-[#3867E8]/[0.07]'
                    : canJump
                    ? 'hover:bg-[#F5F7FB]'
                    : 'cursor-default'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full text-xs font-numeric font-bold flex items-center justify-center shrink-0 ${
                    isCompleted
                      ? 'bg-[#159B76] text-white'
                      : isCurrent
                      ? 'bg-[#3867E8] text-white'
                      : 'bg-[#F5F7FB] text-[#64748B] border border-[#E3E8F0]'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" /> : stepNum}
                </span>
                <div className="min-w-0">
                  <p
                    className={`text-xs font-semibold truncate ${
                      isCurrent
                        ? 'text-[#3867E8]'
                        : isCompleted
                        ? 'text-[#182230]'
                        : 'text-[#64748B]'
                    }`}
                  >
                    {step.title}
                  </p>
                  <p className="text-[11px] text-[#64748B] truncate hidden xl:block">
                    {step.caption}
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function ProductSelector({ products, cartItems, onAdd, onUpdateQuantity }) {
  const getQty = (productId) => {
    const found = cartItems.find((item) => item.id === productId);
    return found ? found.quantity : 0;
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {products.map((product) => {
        const qty = getQty(product.id);
        const unitProfit = product.retailPrice - product.memberPrice;

        return (
          <div
            key={product.id}
            className={`bg-white border rounded-xl p-4 flex flex-col justify-between transition-colors ${
              qty > 0 ? 'border-[#3867E8]' : 'border-[#E3E8F0]'
            }`}
          >
            <div>
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] flex items-center justify-center text-[#152238] shrink-0">
                  <Package className="w-5 h-5 text-[#3867E8]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-[#64748B] flex items-center gap-1.5 flex-wrap">
                    {product.sku && (
                      <>
                        <span className="font-numeric" dir="ltr">
                          {product.sku}
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="font-numeric text-[#19A995] font-medium">
                      {product.bv} BV
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#182230] mt-1 leading-snug">
                    {product.name}
                  </h3>
                </div>
              </div>
              {product.description && (
                <p className="text-xs text-[#64748B] mt-2.5 leading-relaxed">
                  {product.description}
                </p>
              )}
            </div>

            <div className="mt-4 pt-3.5 border-t border-[#E3E8F0] space-y-2.5">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[#64748B] block">قیمت خرده‌فروشی (مشتری)</span>
                  <MoneyDisplay amount={product.retailPrice} size="sm" />
                </div>
                <div>
                  <span className="text-[#64748B] block">قیمت عضو (پرداخت به شرکت)</span>
                  <MoneyDisplay amount={product.memberPrice} size="sm" tone="royal" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs text-[#159B76] font-medium">
                  سود هر عدد: <span className="font-numeric">{unitProfit.toLocaleString('en-US')}</span> تومان
                </span>

                {qty === 0 ? (
                  <button
                    type="button"
                    onClick={() => onAdd(product)}
                    className="h-9 px-3.5 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>افزودن به سفارش</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 bg-[#F5F7FB] border border-[#E3E8F0] rounded-lg p-1">
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(product.id, qty + 1)}
                      aria-label={`افزایش تعداد ${product.name}`}
                      className="w-7 h-7 rounded-md bg-white border border-[#E3E8F0] hover:border-[#3867E8] flex items-center justify-center text-[#182230]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center text-sm font-numeric font-semibold text-[#182230]">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(product.id, qty - 1)}
                      aria-label={`کاهش تعداد ${product.name}`}
                      className="w-7 h-7 rounded-md bg-white border border-[#E3E8F0] hover:border-[#D9534F] flex items-center justify-center text-[#182230]"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function OrderSummary({ items = [], onRemove, onUpdateQuantity, compact = false }) {
  const totals = calculateOrderTotals(items);

  return (
    <div className="bg-white border border-[#E3E8F0] rounded-xl p-5">
      <div className="flex items-center justify-between pb-3.5 border-b border-[#E3E8F0]">
        <h3 className="text-sm font-semibold text-[#182230]">خلاصه اقلام سفارش</h3>
        <span className="text-xs text-[#64748B] font-numeric">{totals.itemCount} عدد کالا</span>
      </div>

      {items.length === 0 ? (
        <p className="py-8 text-center text-xs text-[#64748B]">
          هنوز محصولی به سفارش اضافه نشده است.
        </p>
      ) : (
        <>
          <div className="divide-y divide-[#E3E8F0] max-h-72 overflow-y-auto my-2">
            {items.map((item) => (
              <div key={item.id || item.productId} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#182230] leading-snug">{item.name}</p>
                  <p className="text-[11px] text-[#64748B] mt-1 font-numeric">
                    {item.quantity} × {item.retailPrice.toLocaleString('en-US')} تومان (مشتری)
                  </p>
                </div>

                {!compact && onUpdateQuantity && onRemove && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
                      aria-label={`کم کردن ${item.name}`}
                      className="w-6 h-6 rounded border border-[#E3E8F0] flex items-center justify-center text-[#64748B] hover:text-[#182230]"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-5 text-center text-xs font-numeric font-medium">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
                      aria-label={`زیاد کردن ${item.name}`}
                      className="w-6 h-6 rounded border border-[#E3E8F0] flex items-center justify-center text-[#64748B] hover:text-[#182230]"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      aria-label={`حذف ${item.name}`}
                      className="w-6 h-6 rounded text-[#D9534F] hover:bg-[#D9534F]/10 flex items-center justify-center ms-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="pt-3.5 border-t border-[#E3E8F0] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#64748B]">مجموع قیمت خرده‌فروشی (مبلغ مشتری)</span>
              <MoneyDisplay amount={totals.totalRetailPrice} size="sm" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#64748B]">مجموع قیمت عضو (سهم شرکت)</span>
              <MoneyDisplay amount={totals.totalMemberPrice} size="sm" tone="royal" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#64748B]">سود خرده‌فروشی تخمینی</span>
              <MoneyDisplay amount={totals.estimatedRetailProfit} size="sm" tone="success" />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[#E3E8F0]">
              <span className="text-[#64748B]">مجموع حجم امتیاز (BV)</span>
              <span className="font-numeric font-semibold text-[#19A995]">{totals.totalBv} BV</span>
            </div>
          </div>

          <p className="mt-3 text-[11px] text-[#64748B] leading-relaxed bg-[#F5F7FB] rounded-lg p-2.5 border border-[#E3E8F0]">
            مبالغ نمایش‌داده‌شده جنبه راهنما دارد؛ محاسبه و تایید نهایی مبالغ و BV در سرور Django انجام می‌شود.
          </p>
        </>
      )}
    </div>
  );
}

export function OrderTimeline({ timeline }) {
  return <ActivityTimeline items={timeline} />;
}
