/**
 * Formatting helpers for Persian RTL UI, Toman currency, Jalali dates, and tabular numerals.
 */

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function formatNumber(amount, { persianDigits = false } = {}) {
  const num = Number(amount || 0);
  if (Number.isNaN(num)) return '0';
  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(Math.round(num));
  return persianDigits ? toPersianDigits(formatted) : formatted;
}

export function formatToman(amount, { showUnit = true, showSign = false } = {}) {
  const num = Number(amount || 0);
  const absFormatted = formatNumber(Math.abs(num));
  const sign = showSign ? (num > 0 ? '+' : num < 0 ? '-' : '') : num < 0 ? '-' : '';
  return showUnit ? `${sign}${absFormatted} تومان` : `${sign}${absFormatted}`;
}

export function formatJalaliDate(isoOrJalali) {
  if (!isoOrJalali) return '—';
  // If already stored in Jalali format (e.g. 1405/08/25), normalize display cleanly
  if (/^1[34]\d{2}\/\d{2}\/\d{2}/.test(String(isoOrJalali))) {
    return String(isoOrJalali);
  }
  const date = new Date(isoOrJalali);
  if (Number.isNaN(date.getTime())) return String(isoOrJalali);
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatJalaliDateTime(isoOrJalali) {
  if (!isoOrJalali) return '—';
  if (/^1[34]\d{2}\/\d{2}\/\d{2}/.test(String(isoOrJalali))) {
    return String(isoOrJalali);
  }
  const date = new Date(isoOrJalali);
  if (Number.isNaN(date.getTime())) return String(isoOrJalali);
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function formatPhone(phone) {
  if (!phone) return '—';
  const cleaned = String(phone).replace(/\s+/g, '');
  if (cleaned.length === 11 && cleaned.startsWith('09')) {
    return `${cleaned.slice(0, 4)} ${cleaned.slice(4, 7)} ${cleaned.slice(7)}`;
  }
  return cleaned;
}
