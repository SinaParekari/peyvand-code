/**
 * Form validation utilities for PEYVAND Member Panel.
 */

function normalizePersianDigits(value) {
  return String(value || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function validateCustomerForm(values) {
  const errors = {};
  const name = String(values.fullName || '').trim();
  const phone = normalizePersianDigits(values.phone).replace(/[\s-]+/g, '');
  const address = String(values.address || '').trim();
  const postalCode = normalizePersianDigits(values.postalCode).replace(/\s+/g, '');

  if (name.length < 2) {
    errors.fullName = 'نام و نام خانوادگی مشتری باید حداقل ۲ کاراکتر باشد.';
  }
  if (!/^(09\d{9}|\+989\d{9}|989\d{9})$/.test(phone)) {
    errors.phone = 'شماره موبایل معتبر وارد کنید (مثال: 09123456789).';
  }
  if (!/^\d{10}$/.test(postalCode)) {
    errors.postalCode = 'کد پستی باید دقیقاً ۱۰ رقم باشد.';
  }
  if (address.length < 5) {
    errors.address = 'نشانی کامل تحویل (حداقل ۵ کاراکتر) را وارد کنید.';
  }
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(values.email).trim())) {
    errors.email = 'فرمت ایمیل واردشده معتبر نیست.';
  }
  return errors;
}

export function validateTopUpAmount(amount, { min = 100000, max = 50000000 } = {}) {
  const num = Number(amount);
  if (!amount || Number.isNaN(num) || num <= 0) {
    return 'مبلغ شارژ کیف پول را وارد کنید.';
  }
  if (num < min) {
    return `حداقل مبلغ شارژ ${min.toLocaleString('en-US')} تومان است.`;
  }
  if (num > max) {
    return `حداکثر مبلغ هر تراکنش شارژ ${max.toLocaleString('en-US')} تومان است.`;
  }
  return null;
}

export function validatePayoutForm(values, availableBalance, { minPayout = 200000 } = {}) {
  const errors = {};
  const amount = Number(values.amount);
  const sheba = String(values.sheba || '').replace(/\s+/g, '').toUpperCase();
  const accountHolder = String(values.accountHolder || '').trim();

  if (!values.amount || Number.isNaN(amount) || amount <= 0) {
    errors.amount = 'مبلغ درخواستی برداشت را وارد کنید.';
  } else if (amount < minPayout) {
    errors.amount = `حداقل مبلغ درخواست برداشت ${minPayout.toLocaleString('en-US')} تومان است.`;
  } else if (amount > Number(availableBalance || 0)) {
    errors.amount = 'مبلغ درخواستی نمی‌تواند از موجودی قابل برداشت کیف پول بیشتر باشد.';
  }

  if (!/^IR\d{24}$/.test(sheba)) {
    errors.sheba = 'شماره شبا معتبر ۲۶ کاراکتری با پیشوند IR وارد کنید.';
  }

  if (accountHolder.length < 3) {
    errors.accountHolder = 'نام صاحب حساب بانکی را وارد کنید.';
  }

  return errors;
}

export function validatePasswordChange(values) {
  const errors = {};
  if (!values.currentPassword) {
    errors.currentPassword = 'رمز عبور فعلی را وارد کنید.';
  }
  if (!values.newPassword || values.newPassword.length < 8) {
    errors.newPassword = 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.';
  } else if (!/(?=.*[A-Za-z])(?=.*\d)/.test(values.newPassword)) {
    errors.newPassword = 'رمز عبور جدید باید شامل حداقل یک حرف انگلیسی و یک عدد باشد.';
  }
  if (values.newPassword && values.currentPassword === values.newPassword) {
    errors.newPassword = 'رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد.';
  }
  if (!values.confirmPassword) {
    errors.confirmPassword = 'تکرار رمز عبور جدید را وارد کنید.';
  } else if (values.newPassword !== values.confirmPassword) {
    errors.confirmPassword = 'تکرار رمز عبور با رمز عبور جدید مطابقت ندارد.';
  }
  return errors;
}

export function validateProfileForm(values) {
  const errors = {};
  if (!String(values.firstName || '').trim() || String(values.firstName).trim().length < 2) {
    errors.firstName = 'نام معتبر (حداقل ۲ کاراکتر) وارد کنید.';
  }
  if (!String(values.lastName || '').trim() || String(values.lastName).trim().length < 2) {
    errors.lastName = 'نام خانوادگی معتبر (حداقل ۲ کاراکتر) وارد کنید.';
  }
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(values.email).trim())) {
    errors.email = 'آدرس ایمیل معتبر وارد کنید.';
  }
  const iban = normalizePersianDigits(values.iban || '').replace(/\s+/g, '').toUpperCase();
  if (iban && !/^IR\d{24}$/.test(iban)) {
    errors.iban = 'شماره شبا باید ۲۶ کاراکتر با پیشوند IR و ۲۴ رقم باشد.';
  }
  return errors;
}
