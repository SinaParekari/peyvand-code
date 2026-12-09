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
    <div className="bg-[#152238] text-white rounded-xl p-6 border border-[#1e3152]">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-[#AAB9D0] text-sm">
            <Wallet className="w-4 h-4 text-[#19A995]" />
            <span>موجودی فعلی کیف پول عضو</span>
          </div>
          <div className="mt-3">
            <MoneyDisplay amount={balance} size="2xl" tone="white" />
          </div>
          <p className="mt-2 text-xs text-[#AAB9D0]">
            موجودی ثبت‌شده واقعی در دفتر کل کیف پول · درخواست‌های برداشت در انتظار:{' '}
            <span className="font-numeric text-white font-medium" dir="ltr">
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
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <ArrowDownLeft className="w-4 h-4" />
              <span>شارژ کیف پول</span>
            </button>
          )}
          {onRequestPayout && (
            <button
              type="button"
              onClick={onRequestPayout}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-white/10 hover:bg-white/15 text-white border border-white/15 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <ArrowUpLeft className="w-4 h-4" />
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
      className={`w-full text-start rounded-xl p-5 border transition-colors ${
        selected
          ? 'bg-[#3867E8]/[0.03] border-[#3867E8] ring-1 ring-[#3867E8]'
          : 'bg-white border-[#E3E8F0] hover:border-[#3867E8]/50'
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
