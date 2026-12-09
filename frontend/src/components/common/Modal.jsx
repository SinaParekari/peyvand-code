import React, { useEffect } from 'react';
import { X, AlertTriangle } from 'lucide-react';

export function Modal({ open, onClose, title, subtitle, children, footer, maxWidth = 'max-w-xl' }) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#152238]/55"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className={`bg-white border border-[#E3E8F0] rounded-xl shadow-lg w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden`}>
        <div className="px-6 py-4 border-b border-[#E3E8F0] flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-[#182230]">{title}</h2>
            {subtitle && <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#182230] hover:bg-[#F5F7FB] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">{children}</div>

        {footer && (
          <div className="px-6 py-4 border-t border-[#E3E8F0] bg-[#F5F7FB]/60 flex items-center justify-end gap-3 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfirmationDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'تایید',
  cancelLabel = 'انصراف',
  variant = 'primary',
}) {
  const confirmCls =
    variant === 'danger'
      ? 'bg-[#D9534F] hover:bg-[#c4423e] text-white'
      : 'bg-[#3867E8] hover:bg-[#2c55cc] text-white';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      maxWidth="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg bg-white border border-[#E3E8F0] text-[#152238] hover:bg-[#F5F7FB] text-sm font-medium transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`h-10 px-4 rounded-lg text-sm font-medium transition-colors ${confirmCls}`}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        {variant === 'danger' && (
          <div className="w-10 h-10 rounded-lg bg-[#D9534F]/10 text-[#D9534F] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        )}
        <div className="text-sm text-[#182230] leading-relaxed">{description}</div>
      </div>
    </Modal>
  );
}

export function Tabs({ tabs = [], activeTab, onChange }) {
  return (
    <div
      role="tablist"
      className="flex items-center gap-1 border-b border-[#E3E8F0] overflow-x-auto"
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`relative px-4 py-3 text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 -mb-px ${
              isActive
                ? 'border-[#3867E8] text-[#3867E8]'
                : 'border-transparent text-[#64748B] hover:text-[#182230]'
            }`}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className="ms-1.5 text-xs font-numeric text-[#64748B]">({tab.count})</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
