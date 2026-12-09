import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Info,
  Loader2,
} from 'lucide-react';
import { getPasswordRequirements } from '../../utils/authValidators.js';

export function PasswordInput({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  required = false,
  placeholder = '••••••••',
  autoComplete,
  disabled = false,
  className = '',
  name,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-[#182230] mb-1.5">
          {label}
          {required && <span className="text-[#D9534F] ms-1">*</span>}
        </label>
      )}
      <div className="relative" dir="ltr">
        <input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          className={`w-full h-10 ps-3.5 pe-11 rounded-lg bg-white border text-sm text-[#182230] font-numeric placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#3867E8]/25 focus:border-[#3867E8] disabled:bg-[#F5F7FB] disabled:text-[#64748B] transition-colors ${
            error ? 'border-[#D9534F] focus:border-[#D9534F] focus:ring-[#D9534F]/20' : 'border-[#E3E8F0]'
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          disabled={disabled}
          aria-label={visible ? `پنهان کردن ${label || 'رمز عبور'}` : `نمایش ${label || 'رمز عبور'}`}
          aria-pressed={visible}
          className="absolute inset-y-0 end-0 px-3 flex items-center justify-center text-[#64748B] hover:text-[#182230] focus:outline-none focus-visible:text-[#3867E8] disabled:opacity-50"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-[#D9534F] leading-relaxed">
          {error}
        </p>
      )}
      {!error && hint && <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">{hint}</p>}
    </div>
  );
}

export function PasswordRequirementsList({ password = '', title = 'الزامات رمز عبور امن' }) {
  const requirements = getPasswordRequirements(password);

  return (
    <div className="rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] p-3.5">
      <p className="text-xs font-semibold text-[#182230] mb-2.5">{title}</p>
      <ul className="space-y-1.5" aria-label={title}>
        {requirements.map((item) => (
          <li
            key={item.id}
            className={`flex items-center gap-2 text-xs transition-colors ${
              item.met ? 'text-[#159B76] font-medium' : 'text-[#64748B]'
            }`}
          >
            {item.met ? (
              <Check className="w-3.5 h-3.5 text-[#159B76] shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="w-3 h-3 text-[#94A3B8] shrink-0" aria-hidden="true" />
            )}
            <span>{item.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const ALERT_STYLES = {
  error: {
    container: 'bg-[#D9534F]/[0.06] border-[#D9534F]/30 text-[#991B1B]',
    iconColor: 'text-[#D9534F]',
    Icon: AlertCircle,
    role: 'alert',
  },
  warning: {
    container: 'bg-[#E6A23C]/[0.09] border-[#E6A23C]/40 text-[#854D0E]',
    iconColor: 'text-[#D97706]',
    Icon: AlertTriangle,
    role: 'alert',
  },
  success: {
    container: 'bg-[#159B76]/[0.07] border-[#159B76]/30 text-[#0F5132]',
    iconColor: 'text-[#159B76]',
    Icon: CheckCircle2,
    role: 'status',
  },
  info: {
    container: 'bg-[#3867E8]/[0.06] border-[#3867E8]/25 text-[#1E3A8A]',
    iconColor: 'text-[#3867E8]',
    Icon: Info,
    role: 'status',
  },
};

export function AuthAlert({ variant = 'error', title, message, className = '' }) {
  const style = ALERT_STYLES[variant] || ALERT_STYLES.error;
  const Icon = style.Icon;

  return (
    <div
      role={style.role}
      className={`rounded-lg border px-3.5 py-3 flex items-start gap-2.5 text-sm ${style.container} ${className}`}
    >
      <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
      <div className="min-w-0 leading-relaxed">
        {title && <p className="font-semibold text-xs sm:text-sm">{title}</p>}
        {message && <p className={`${title ? 'mt-0.5' : ''} text-xs sm:text-[13px]`}>{message}</p>}
      </div>
    </div>
  );
}

export function AuthSubmitButton({
  loading = false,
  loadingLabel = 'در حال بررسی...',
  children,
  disabled = false,
  className = '',
  type = 'submit',
  onClick,
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`w-full h-10 sm:h-11 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] active:bg-[#2449b5] disabled:opacity-65 disabled:cursor-not-allowed text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${className}`}
    >
      {loading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
          <span>{loadingLabel}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
