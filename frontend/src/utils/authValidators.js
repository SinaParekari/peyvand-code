/**
 * Pure authentication validation and role-routing helpers for PEYVAND.
 */

export const USER_ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  MANAGER: 'MANAGER',
  OPERATOR: 'OPERATOR',
  MEMBER: 'MEMBER',
};

export const ROLE_LABELS_FA = {
  SUPER_ADMIN: 'مدیر ارشد سیستم (SUPER_ADMIN)',
  MANAGER: 'مدیر مجموعه (MANAGER)',
  OPERATOR: 'اپراتور عملیات (OPERATOR)',
  MEMBER: 'عضو شبکه فروش (MEMBER)',
};

export function getRoleDashboardRoute(role) {
  switch (role) {
    case USER_ROLES.SUPER_ADMIN:
    case USER_ROLES.MANAGER:
    case USER_ROLES.OPERATOR:
      return '/staff/dashboard';
    case USER_ROLES.MEMBER:
    default:
      return '/';
  }
}

export function normalizeAuthIdentifier(value) {
  return String(value || '').trim().replace(/\s+/g, '');
}

export function validateLoginForm(values) {
  const errors = {};
  const identifier = normalizeAuthIdentifier(values.identifier);
  const password = String(values.password || '');

  if (!identifier) {
    errors.identifier = 'نام کاربری یا شماره موبایل خود را وارد کنید.';
  } else if (identifier.length < 3) {
    errors.identifier = 'نام کاربری یا شماره موبایل معتبر وارد کنید.';
  }

  if (!password) {
    errors.password = 'رمز عبور خود را وارد کنید.';
  } else if (password.length < 6) {
    errors.password = 'رمز عبور باید حداقل ۶ کاراکتر باشد.';
  }

  return errors;
}

export function validateForgotPasswordForm(values) {
  const errors = {};
  const phone = normalizeAuthIdentifier(values.phone);

  if (!phone) {
    errors.phone = 'شماره موبایل ثبت‌شده در حساب کاربری را وارد کنید.';
  } else if (!/^09\d{9}$/.test(phone)) {
    errors.phone = 'شماره موبایل معتبر ۱۱ رقمی با پیشوند 09 وارد کنید (مثال: 09123487612).';
  }

  return errors;
}

export function getPasswordRequirements(password = '') {
  const pw = String(password || '');
  return [
    {
      id: 'minLength',
      label: 'حداقل ۸ کاراکتر',
      met: pw.length >= 8,
    },
    {
      id: 'hasLetter',
      label: 'شامل حداقل یک حرف انگلیسی (a-z یا A-Z)',
      met: /[A-Za-z]/.test(pw),
    },
    {
      id: 'hasNumber',
      label: 'شامل حداقل یک عدد (0-9)',
      met: /\d/.test(pw),
    },
    {
      id: 'noSpaces',
      label: 'بدون فاصله خالی (Space)',
      met: pw.length > 0 && !/\s/.test(pw),
    },
  ];
}

export function isPasswordStrongEnough(password) {
  return getPasswordRequirements(password).every((req) => req.met);
}

export function validateResetPasswordForm(values) {
  const errors = {};
  const newPassword = String(values.newPassword || '');
  const confirmPassword = String(values.confirmPassword || '');

  if (!newPassword) {
    errors.newPassword = 'رمز عبور جدید را وارد کنید.';
  } else if (!isPasswordStrongEnough(newPassword)) {
    errors.newPassword = 'رمز عبور جدید باید تمام الزامات امنیتی زیر را برآورده کند.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'تکرار رمز عبور جدید را وارد کنید.';
  } else if (newPassword !== confirmPassword) {
    errors.confirmPassword = 'تکرار رمز عبور با رمز عبور جدید مطابقت ندارد.';
  }

  return errors;
}

export function validateAuthenticatedPasswordChange(values) {
  const errors = {};
  const currentPassword = String(values.currentPassword || '');
  const newPassword = String(values.newPassword || '');
  const confirmPassword = String(values.confirmPassword || '');

  if (!currentPassword) {
    errors.currentPassword = 'رمز عبور فعلی را وارد کنید.';
  }

  if (!newPassword) {
    errors.newPassword = 'رمز عبور جدید را وارد کنید.';
  } else if (!isPasswordStrongEnough(newPassword)) {
    errors.newPassword = 'رمز عبور جدید باید تمام الزامات امنیتی زیر را برآورده کند.';
  } else if (currentPassword && currentPassword === newPassword) {
    errors.newPassword = 'رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'تکرار رمز عبور جدید را وارد کنید.';
  } else if (newPassword !== confirmPassword) {
    errors.confirmPassword = 'تکرار رمز عبور با رمز عبور جدید مطابقت ندارد.';
  }

  return errors;
}
