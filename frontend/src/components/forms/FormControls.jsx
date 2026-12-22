import React from 'react';
import { Search, X } from 'lucide-react';

export function FormInput({
  id,
  label,
  error,
  hint,
  required = false,
  dir,
  className = '',
  endAdornment,
  ...props
}) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-[#182230] mb-1.5">
          {label}
          {required && <span className="text-[#D9534F] ms-1">*</span>}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          dir={dir}
          className={`w-full h-10.5 px-3.5 rounded-xl bg-white border text-sm text-[#182230] placeholder:text-[#94A3B8] hover:border-[#CBD5E1] focus:outline-none focus:ring-4 focus:ring-[#3867E8]/12 focus:border-[#3867E8] disabled:bg-[#F5F7FB] disabled:text-[#64748B] transition-all ${
            error ? 'border-[#D9534F] focus:border-[#D9534F] focus:ring-[#D9534F]/15' : 'border-[#E3E8F0]'
          } ${endAdornment ? 'pe-10' : ''}`}
          {...props}
        />
        {endAdornment && (
          <div className="absolute inset-y-0 end-0 flex items-center pe-2.5">{endAdornment}</div>
        )}
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-[#D9534F]">{error}</p>}
      {!error && hint && <p className="mt-1 text-xs text-[#64748B]">{hint}</p>}
    </div>
  );
}

export function FormSelect({ id, label, error, required = false, options = [], className = '', ...props }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-[#182230] mb-1.5">
          {label}
          {required && <span className="text-[#D9534F] ms-1">*</span>}
        </label>
      )}
      <select
        id={id}
        className={`w-full h-10.5 px-3 rounded-xl bg-white border text-sm text-[#182230] hover:border-[#CBD5E1] focus:outline-none focus:ring-4 focus:ring-[#3867E8]/12 focus:border-[#3867E8] transition-all ${
          error ? 'border-[#D9534F]' : 'border-[#E3E8F0]'
        }`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <p role="alert" className="mt-1 text-xs text-[#D9534F]">{error}</p>}
    </div>
  );
}

export function FormTextarea({ id, label, error, required = false, rows = 3, className = '', ...props }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-[#182230] mb-1.5">
          {label}
          {required && <span className="text-[#D9534F] ms-1">*</span>}
        </label>
      )}
      <textarea
        id={id}
        rows={rows}
        className={`w-full p-3.5 rounded-xl bg-white border text-sm text-[#182230] placeholder:text-[#94A3B8] hover:border-[#CBD5E1] focus:outline-none focus:ring-4 focus:ring-[#3867E8]/12 focus:border-[#3867E8] transition-all ${
          error ? 'border-[#D9534F]' : 'border-[#E3E8F0]'
        }`}
        {...props}
      />
      {error && <p role="alert" className="mt-1 text-xs text-[#D9534F]">{error}</p>}
    </div>
  );
}

export function FormCheckbox({ id, label, checked, onChange, description }) {
  return (
    <label htmlFor={id} className="flex items-start gap-2.5 cursor-pointer select-none">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="mt-1 w-4 h-4 rounded border-[#CBD5E1] text-[#3867E8] focus:ring-[#3867E8]"
      />
      <div>
        <span className="text-sm font-medium text-[#182230]">{label}</span>
        {description && <p className="text-xs text-[#64748B] mt-0.5">{description}</p>}
      </div>
    </label>
  );
}

export function SearchInput({ value, onChange, placeholder = 'جستجو...', ariaLabel = 'جستجو', className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 text-[#64748B] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="w-full h-10.5 ps-10 pe-9 rounded-xl bg-white border border-[#E3E8F0] text-sm text-[#182230] placeholder:text-[#94A3B8] hover:border-[#CBD5E1] focus:outline-none focus:ring-4 focus:ring-[#3867E8]/12 focus:border-[#3867E8] transition-all"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="پاک کردن جستجو"
          className="absolute top-1/2 -translate-y-1/2 end-2.5 text-[#64748B] hover:text-[#182230] p-1"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export function DateRangeFilter({ fromDate, toDate, onFromChange, onToChange, options = [] }) {
  const defaultMonths =
    options.length > 0
      ? options
      : [
          { value: '', label: 'همه تاریخ‌ها' },
          { value: '1405/08', label: 'آبان ۱۴۰۵' },
          { value: '1405/07', label: 'مهر ۱۴۰۵' },
          { value: '1405/06', label: 'شهریور ۱۴۰۵' },
        ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label="بازه زمانی از"
        value={fromDate}
        onChange={(e) => onFromChange(e.target.value)}
        className="h-10.5 px-3.5 rounded-xl bg-white border border-[#E3E8F0] text-sm text-[#182230] hover:border-[#CBD5E1] focus:outline-none focus:ring-4 focus:ring-[#3867E8]/12 focus:border-[#3867E8] transition-all"
      >
        {defaultMonths.map((m) => (
          <option key={m.value || 'all-from'} value={m.value}>
            {m.value ? `دوره: ${m.label}` : m.label}
          </option>
        ))}
      </select>
      {onToChange && (
        <input
          type="text"
          value={toDate}
          onChange={(e) => onToChange(e.target.value)}
          placeholder="تا تاریخ (مثلاً 1405/08/30)"
          aria-label="تا تاریخ"
          dir="ltr"
          className="h-10.5 w-44 px-3.5 rounded-xl bg-white border border-[#E3E8F0] text-xs font-numeric text-[#182230] placeholder:text-[#94A3B8] hover:border-[#CBD5E1] focus:outline-none focus:ring-4 focus:ring-[#3867E8]/12 focus:border-[#3867E8] transition-all"
        />
      )}
    </div>
  );
}
