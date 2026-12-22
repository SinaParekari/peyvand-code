import React from 'react';

export default function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
      <div className="min-w-0 flex items-start gap-3">
        <span
          aria-hidden="true"
          className="hidden sm:block w-1 h-7 rounded-full bg-gradient-to-b from-[#3867E8] to-[#19A995] shrink-0 mt-0.5"
        />
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-[#152238] tracking-tight">{title}</h1>
          {subtitle && (
            <p className="text-sm text-[#64748B] mt-1 leading-relaxed">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </div>
  );
}
