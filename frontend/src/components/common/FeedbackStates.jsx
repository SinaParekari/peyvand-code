import React from 'react';
import { Inbox, AlertCircle, Check, Clock, X } from 'lucide-react';

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="bg-white border border-[#E3E8F0] rounded-xl py-12 px-6 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] flex items-center justify-center text-[#64748B]">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-[#182230]">{title}</h3>
      {description && (
        <p className="mt-1.5 text-sm text-[#64748B] max-w-md leading-relaxed">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function LoadingState({ rows = 5 }) {
  return (
    <div className="bg-white border border-[#E3E8F0] rounded-xl overflow-hidden" aria-busy="true">
      <div className="px-5 py-3.5 border-b border-[#E3E8F0] bg-[#F5F7FB]/60 flex items-center gap-4">
        <div className="h-3.5 w-24 bg-[#E3E8F0] rounded animate-pulse" />
        <div className="h-3.5 w-32 bg-[#E3E8F0] rounded animate-pulse" />
        <div className="h-3.5 w-20 bg-[#E3E8F0] rounded animate-pulse" />
      </div>
      <div className="divide-y divide-[#E3E8F0]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="h-4 w-1/4 bg-[#F5F7FB] rounded animate-pulse" />
            <div className="h-4 w-1/3 bg-[#F5F7FB] rounded animate-pulse" />
            <div className="h-4 w-20 bg-[#F5F7FB] rounded animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ErrorState({ title = 'خطا در بارگذاری اطلاعات', description, onRetry }) {
  return (
    <div className="bg-white border border-[#D9534F]/30 rounded-xl py-10 px-6 text-center flex flex-col items-center">
      <div className="w-11 h-11 rounded-xl bg-[#D9534F]/10 text-[#D9534F] flex items-center justify-center">
        <AlertCircle className="w-6 h-6" />
      </div>
      <h3 className="mt-3 text-base font-semibold text-[#182230]">{title}</h3>
      {description && <p className="mt-1 text-sm text-[#64748B] max-w-md">{description}</p>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 h-9 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium transition-colors"
        >
          تلاش مجدد
        </button>
      )}
    </div>
  );
}

export function ActivityTimeline({ items = [] }) {
  return (
    <ol className="relative space-y-5">
      {items.map((step, index) => {
        const isLast = index === items.length - 1;
        const isDone = Boolean(step.completed);
        const isDanger = Boolean(step.isDanger);

        return (
          <li key={step.key || index} className="relative flex items-start gap-3.5">
            {!isLast && (
              <span
                aria-hidden="true"
                className={`absolute top-7 start-[13px] w-px h-[calc(100%+0.5rem)] ${
                  isDone ? 'bg-[#159B76]/40' : 'bg-[#E3E8F0]'
                }`}
              />
            )}
            <span
              className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center shrink-0 border ${
                isDanger
                  ? 'bg-[#D9534F] border-[#D9534F] text-white'
                  : isDone
                  ? 'bg-[#159B76] border-[#159B76] text-white'
                  : 'bg-white border-[#CBD5E1] text-[#64748B]'
              }`}
            >
              {isDanger ? (
                <X className="w-3.5 h-3.5" />
              ) : isDone ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Clock className="w-3.5 h-3.5" />
              )}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className={`text-sm font-medium ${isDone ? 'text-[#182230]' : 'text-[#64748B]'}`}>
                {step.label}
              </p>
              <p className="text-xs text-[#64748B] mt-0.5 font-numeric">
                {step.date || 'در انتظار انجام'}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function Tooltip({ text, children }) {
  return (
    <span className="relative group inline-flex items-center">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute bottom-full mb-2 start-1/2 -translate-x-1/2 z-40 px-2.5 py-1.5 rounded-md bg-[#152238] text-white text-xs whitespace-nowrap shadow-sm"
      >
        {text}
      </span>
    </span>
  );
}
