import React from 'react';
import { Wallet, Link2, Check, ArrowUpLeft, ArrowDownLeft } from 'lucide-react';
import { formatNumber } from '../../utils/formatters.js';

export function MoneyDisplay({
  amount,
  showUnit = true,
  showSign = false,
  size = 'md',
  tone = 'default',
  className = '',
}) {
  const num = Number(amount || 0);
  const abs = formatNumber(Math.abs(num));
  const sign = showSign ? (num > 0 ? '+' : num < 0 ? '-' : '') : num < 0 ? '-' : '';

  const sizeMap = {
    xs: 'text-xs',
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-xl',
    xl: 'text-2xl',
    '2xl': 'text-3xl',
  };

  const toneMap = {
    default: 'text-[#182230]',
    muted: 'text-[#64748B]',
    success: 'text-[#159B76]',
    danger: 'text-[#D9534F]',
    royal: 'text-[#3867E8]',
    teal: 'text-[#19A995]',
    white: 'text-white',
  };

  return (
    <span className={`inline-flex items-baseline gap-1 font-semibold ${sizeMap[size]} ${toneMap[tone]} ${className}`}>
      <span className="font-numeric" dir="ltr">
        {sign}
        {abs}
      </span>
      {showUnit && <span className="text-[0.72em] font-normal opacity-80">تومان</span>}
    </span>
  );
}

export function WalletBalanceCard({
  balance,
  pendingPayoutAmount = 0,
  onTopUp,
  onRequestPayout,
}) {
  return (
    <div className="relative overflow-hidden bg-gradient-to-l from-[#152238] via-[#1B3156] to-[#112440] text-white rounded-2xl p-6 sm:p-7 shadow-[0_14px_34px_-12px_rgba(21,34,56,0.38)] border border-white/[0.06]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -start-10 w-60 h-60 rounded-full bg-[#3867E8]/26 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 end-10 w-60 h-60 rounded-full bg-[#19A995]/22 blur-3xl"
      />
      <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#D6E2F5] text-xs font-medium">
            <Wallet className="w-3.5 h-3.5 text-[#5CEAD5]" />
            <span>موجودی فعلی کیف پول عضو</span>
          </div>
          <div className="mt-3.5">
            <MoneyDisplay amount={balance} size="2xl" tone="white" />
          </div>
          <p className="mt-2.5 text-xs text-[#B7C6DC]">
            موجودی ثبت‌شده واقعی در دفتر کل کیف پول · درخواست‌های برداشت در انتظار:{' '}
            <span className="font-numeric text-[#5CEAD5] font-semibold" dir="ltr">
              {formatNumber(pendingPayoutAmount)}
            </span>{' '}
            تومان
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {onTopUp && (
            <button
              type="button"
              onClick={onTopUp}
              className="inline-flex items-center justify-center gap-2 h-10.5 px-5 rounded-xl bg-gradient-to-l from-[#3867E8] to-[#2c55cc] hover:from-[#4775f5] hover:to-[#325ed9] text-white text-sm font-semibold shadow-[0_8px_22px_-6px_rgba(56,103,232,0.75)] hover:-translate-y-0.5 transition-all whitespace-nowrap"
            >
              <ArrowDownLeft className="w-4 h-4" />
              <span>شارژ کیف پول</span>
            </button>
          )}
          {onRequestPayout && (
            <button
              type="button"
              onClick={onRequestPayout}
              className="inline-flex items-center justify-center gap-2 h-10.5 px-5 rounded-xl bg-white/10 hover:bg-white/16 text-white border border-white/15 backdrop-blur-xs text-sm font-semibold transition-all whitespace-nowrap"
            >
              <ArrowUpLeft className="w-4 h-4 text-[#5CEAD5]" />
              <span>درخواست برداشت وجه</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function PaymentMethodCard({
  method,
  title,
  subtitle,
  points = [],
  highlightNote,
  selected,
  disabled = false,
  onSelect,
}) {
  const Icon = method === 'WALLET' ? Wallet : Link2;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelect(method)}
      aria-pressed={selected}
      className={`w-full text-start rounded-2xl p-5 border transition-all duration-200 ${
        selected
          ? 'bg-[#3867E8]/[0.04] border-[#3867E8] ring-2 ring-[#3867E8]/25 shadow-[0_8px_22px_-10px_rgba(56,103,232,0.35)]'
          : 'bg-white border-[#E3E8F0] hover:border-[#3867E8]/45 hover:shadow-[0_6px_18px_-8px_rgba(21,34,56,0.08)]'
      } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              selected ? 'bg-[#3867E8] text-white' : 'bg-[#F5F7FB] text-[#152238]'
            }`}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#182230]">{title}</h3>
            <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>
          </div>
        </div>
        <span
          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
            selected
              ? 'bg-[#3867E8] border-[#3867E8] text-white'
              : 'border-[#CBD5E1] bg-white'
          }`}
        >
          {selected && <Check className="w-3.5 h-3.5" />}
        </span>
      </div>

      <ul className="mt-4 space-y-2 text-sm text-[#182230] border-t border-[#E3E8F0] pt-4">
        {points.map((pt, idx) => (
          <li key={idx} className="flex items-start gap-2 leading-relaxed">
            <span className="text-[#3867E8] font-bold mt-0.5">•</span>
            <span>{pt}</span>
          </li>
        ))}
      </ul>

      {highlightNote && (
        <div className="mt-4 p-3 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] text-xs text-[#182230] leading-relaxed">
          {highlightNote}
        </div>
      )}
    </button>
  );
}
