import React from 'react';

const STATUS_MAP = {
  // Order statuses
  PENDING: { label: 'در انتظار پرداخت', cls: 'bg-[#E6A23C]/12 text-[#A56A0F] border-[#E6A23C]/25' },
  PAID: { label: 'پرداخت‌شده', cls: 'bg-[#3867E8]/10 text-[#254EC0] border-[#3867E8]/25' },
  PROCESSING: { label: 'در حال آماده‌سازی', cls: 'bg-[#3867E8]/10 text-[#254EC0] border-[#3867E8]/25' },
  SHIPPED: { label: 'ارسال‌شده', cls: 'bg-[#19A995]/12 text-[#0F7668] border-[#19A995]/25' },
  DELIVERED: { label: 'تحویل‌شده', cls: 'bg-[#159B76]/12 text-[#0E7458] border-[#159B76]/25' },
  CANCELLED: { label: 'لغوشده', cls: 'bg-[#64748B]/12 text-[#475569] border-[#64748B]/25' },
  FAILED: { label: 'ناموفق', cls: 'bg-[#D9534F]/12 text-[#B03430] border-[#D9534F]/25' },

  // Payment statuses
  AWAITING_PAYMENT: { label: 'در انتظار پرداخت مشتری', cls: 'bg-[#E6A23C]/12 text-[#A56A0F] border-[#E6A23C]/25' },
  PENDING_WALLET_DEBIT: { label: 'در انتظار تایید کسر کیف پول', cls: 'bg-[#E6A23C]/12 text-[#A56A0F] border-[#E6A23C]/25' },

  // Profit settlement statuses
  CREDITED_TO_WALLET: { label: 'واریز شده به کیف پول', cls: 'bg-[#159B76]/12 text-[#0E7458] border-[#159B76]/25' },
  SETTLED_EXTERNALLY: { label: 'تسویه مستقیم خارج از سامانه', cls: 'bg-[#64748B]/12 text-[#475569] border-[#64748B]/25' },
  PENDING_DELIVERY: { label: 'منوط به تحویل موفق سفارش', cls: 'bg-[#E6A23C]/12 text-[#A56A0F] border-[#E6A23C]/25' },
  NOT_APPLICABLE: { label: 'غیرقابل اعمال', cls: 'bg-[#64748B]/10 text-[#64748B] border-[#E3E8F0]' },

  // Top-up & Payout statuses
  SUCCESS: { label: 'موفق', cls: 'bg-[#159B76]/12 text-[#0E7458] border-[#159B76]/25' },
  COMPLETED: { label: 'تکمیل‌شده', cls: 'bg-[#159B76]/12 text-[#0E7458] border-[#159B76]/25' },
  VERIFIED: { label: 'تاییدشده', cls: 'bg-[#159B76]/12 text-[#0E7458] border-[#159B76]/25' },
  PENDING_VERIFICATION: { label: 'در انتظار تایید درگاه', cls: 'bg-[#E6A23C]/12 text-[#A56A0F] border-[#E6A23C]/25' },
  APPROVED: { label: 'تاییدشده توسط واحد مالی', cls: 'bg-[#3867E8]/10 text-[#254EC0] border-[#3867E8]/25' },
  REJECTED: { label: 'ردشده', cls: 'bg-[#D9534F]/12 text-[#B03430] border-[#D9534F]/25' },

  // Member & Wallet & Commission statuses
  ACTIVE: { label: 'فعال', cls: 'bg-[#159B76]/12 text-[#0E7458] border-[#159B76]/25' },
  INACTIVE: { label: 'غیرفعال', cls: 'bg-[#64748B]/12 text-[#475569] border-[#64748B]/25' },
  SUSPENDED: { label: 'تعلیق‌شده', cls: 'bg-[#D9534F]/12 text-[#B03430] border-[#D9534F]/25' },
  CREDIT: { label: 'واریز (بستانکار)', cls: 'bg-[#159B76]/12 text-[#0E7458] border-[#159B76]/25' },
  DEBIT: { label: 'برداشت (بدهکار)', cls: 'bg-[#D9534F]/12 text-[#B03430] border-[#D9534F]/25' },
  CREDITED: { label: 'واریز شده به کیف پول', cls: 'bg-[#159B76]/12 text-[#0E7458] border-[#159B76]/25' },
  PENDING_SETTLEMENT: { label: 'محاسبه‌شده (در انتظار واریز)', cls: 'bg-[#E6A23C]/12 text-[#A56A0F] border-[#E6A23C]/25' },
  FINALIZED: { label: 'نهایی‌شده', cls: 'bg-[#159B76]/12 text-[#0E7458] border-[#159B76]/25' },
};

const DOT_COLOR_MAP = {
  PENDING: 'bg-[#E6A23C]',
  PAID: 'bg-[#3867E8]',
  PROCESSING: 'bg-[#3867E8]',
  SHIPPED: 'bg-[#19A995]',
  DELIVERED: 'bg-[#159B76]',
  CANCELLED: 'bg-[#64748B]',
  FAILED: 'bg-[#D9534F]',
  AWAITING_PAYMENT: 'bg-[#E6A23C]',
  PENDING_WALLET_DEBIT: 'bg-[#E6A23C]',
  CREDITED_TO_WALLET: 'bg-[#159B76]',
  SETTLED_EXTERNALLY: 'bg-[#64748B]',
  PENDING_DELIVERY: 'bg-[#E6A23C]',
  NOT_APPLICABLE: 'bg-[#94A3B8]',
  SUCCESS: 'bg-[#159B76]',
  COMPLETED: 'bg-[#159B76]',
  VERIFIED: 'bg-[#159B76]',
  PENDING_VERIFICATION: 'bg-[#E6A23C]',
  APPROVED: 'bg-[#3867E8]',
  REJECTED: 'bg-[#D9534F]',
  ACTIVE: 'bg-[#159B76]',
  INACTIVE: 'bg-[#64748B]',
  SUSPENDED: 'bg-[#D9534F]',
  CREDIT: 'bg-[#159B76]',
  DEBIT: 'bg-[#D9534F]',
  CREDITED: 'bg-[#159B76]',
  PENDING_SETTLEMENT: 'bg-[#E6A23C]',
  FINALIZED: 'bg-[#159B76]',
};

export function getStatusLabel(status) {
  return STATUS_MAP[status]?.label || status;
}

export default function StatusBadge({ status, customLabel, className = '' }) {
  const config = STATUS_MAP[status] || {
    label: customLabel || status || 'نامشخص',
    cls: 'bg-[#F5F7FB] text-[#64748B] border-[#E3E8F0]',
  };
  const dotCls = DOT_COLOR_MAP[status] || 'bg-[#94A3B8]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded-full border whitespace-nowrap shrink-0 ${config.cls} ${className}`}
    >
      <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}`} />
      <span>{customLabel || config.label}</span>
    </span>
  );
}
