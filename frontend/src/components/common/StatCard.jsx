import React from 'react';

export default function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'navy',
  action,
}) {
  const iconToneMap = {
    navy: 'bg-[#152238]/8 text-[#152238]',
    royal: 'bg-[#3867E8]/10 text-[#3867E8]',
    teal: 'bg-[#19A995]/12 text-[#19A995]',
    success: 'bg-[#159B76]/12 text-[#159B76]',
    warning: 'bg-[#E6A23C]/14 text-[#A56A0F]',
    danger: 'bg-[#D9534F]/12 text-[#D9534F]',
  };

  return (
    <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-[#64748B] leading-relaxed">{label}</span>
        {Icon && (
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconToneMap[accent] || iconToneMap.navy}`}>
            <Icon className="w-[18px] h-[18px]" />
          </div>
        )}
      </div>

      <div className="mt-3">
        <div className="text-xl font-bold text-[#182230] leading-snug">{value}</div>
        {subtext && <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">{subtext}</p>}
      </div>

      {action && <div className="mt-3 pt-3 border-t border-[#E3E8F0]">{action}</div>}
    </div>
  );
}
