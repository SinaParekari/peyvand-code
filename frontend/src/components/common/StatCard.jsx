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
    navy: 'bg-gradient-to-br from-[#152238]/10 to-[#152238]/5 text-[#152238] ring-1 ring-[#152238]/10',
    royal: 'bg-gradient-to-br from-[#3867E8]/15 to-[#3867E8]/5 text-[#3867E8] ring-1 ring-[#3867E8]/15',
    teal: 'bg-gradient-to-br from-[#19A995]/18 to-[#19A995]/6 text-[#128978] ring-1 ring-[#19A995]/20',
    success: 'bg-gradient-to-br from-[#159B76]/18 to-[#159B76]/6 text-[#0E7458] ring-1 ring-[#159B76]/20',
    warning: 'bg-gradient-to-br from-[#E6A23C]/20 to-[#E6A23C]/8 text-[#A56A0F] ring-1 ring-[#E6A23C]/25',
    danger: 'bg-gradient-to-br from-[#D9534F]/18 to-[#D9534F]/6 text-[#B83834] ring-1 ring-[#D9534F]/20',
  };

  const accentBarMap = {
    navy: 'from-[#152238] to-[#324D78]',
    royal: 'from-[#3867E8] to-[#5C89FF]',
    teal: 'from-[#19A995] to-[#2EC7B2]',
    success: 'from-[#159B76] to-[#24B890]',
    warning: 'from-[#E6A23C] to-[#F2BA60]',
    danger: 'from-[#D9534F] to-[#E97470]',
  };

  return (
    <div className="group relative overflow-hidden surface-card surface-card-interactive p-5 flex flex-col justify-between">
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l ${accentBarMap[accent] || accentBarMap.navy} opacity-80 group-hover:opacity-100 transition-opacity`}
      />
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-[#64748B] leading-relaxed">{label}</span>
        {Icon && (
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${iconToneMap[accent] || iconToneMap.navy}`}
          >
            <Icon className="w-[18px] h-[18px]" />
          </div>
        )}
      </div>

      <div className="mt-3.5">
        <div className="text-xl sm:text-[22px] font-bold text-[#152238] leading-snug tracking-tight">
          {value}
        </div>
        {subtext && <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">{subtext}</p>}
      </div>

      {action && <div className="mt-3.5 pt-3 border-t border-[#E3E8F0]/80">{action}</div>}
    </div>
  );
}
