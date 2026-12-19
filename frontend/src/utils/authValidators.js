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

export function normalizeDigits(value) {
  return String(value || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function normalizeAuthIdentifier(value) {
  return normalizeDigits(value).trim().replace(/[\s-]+/g, '');
}

export function isValidIranMobile(value) {
  const cleaned = normalizeAuthIdentifier(value);
  return /^(09\d{9}|\+989\d{9}|989\d{9})$/.test(cleaned);
}

/**
 * Converts Iranian mobile input (09xxxxxxxxx, 989xxxxxxxxx, +989xxxxxxxxx)
 * to E.164 (+989xxxxxxxxx) matching Django PhoneNumberField(region="IR").
 */
export function normalizeIranPhoneToE164(value) {
  const cleaned = normalizeAuthIdentifier(value);
  if (/^09\d{9}$/.test(cleaned)) {
    return `+98${cleaned.slice(1)}`;
  }
  if (/^989\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return cleaned;
}

export function formatIranPhoneLocal(value) {
  const cleaned = normalizeAuthIdentifier(value);
  if (/^\+989\d{9}$/.test(cleaned)) {
    return `0${cleaned.slice(3)}`;
  }
  return cleaned;
}

export function validateLoginForm(values) {
  const errors = {};
  const identifier = normalizeAuthIdentifier(values.identifier);
  const password = String(values.password || '');

  if (!identifier) {
    errors.identifier = 'شماره موبایل خود را وارد کنید.';
  } else if (!isValidIranMobile(identifier)) {
    errors.identifier = 'شماره موبایل معتبر وارد کنید (مثال: 09123487612 یا +989123487612).';
  }

  if (!password) {
    errors.password = 'رمز عبور خود را وارد کنید.';
  }

  return errors;
}

export function validateForgotPasswordForm(values) {
  const errors = {};
  const phone = normalizeAuthIdentifier(values.phone);

  if (!phone) {
    errors.phone = 'شماره موبایل ثبت‌شده در حساب کاربری را وارد کنید.';
  } else if (!isValidIranMobile(phone)) {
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

/**
 * Exact Django MemberProfile status choices.
 */
export const APPROVAL_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
};

export const MEMBERSHIP_STATUS = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  SUSPENDED: 'SUSPENDED',
};

export const APPROVAL_STATUS_LABELS_FA = {
  PENDING: 'در انتظار تأیید',
  APPROVED: 'تأیید شده',
  REJECTED: 'رد شده',
};

export const MEMBERSHIP_STATUS_LABELS_FA = {
  ACTIVE: 'فعال',
  INACTIVE: 'غیرفعال',
  SUSPENDED: 'تعلیق شده',
};

export function extractReferralCodeFromSearch(search = '') {
  const params = new URLSearchParams(search || '');
  const raw = params.get('ref');
  return raw ? String(raw).trim().toUpperCase() : '';
}

/**
 * Evaluates whether a MEMBER account may access the Member Panel
 * based on exact Django ApprovalStatus and MembershipStatus choices.
 */
export function evaluateMemberAccess({
  approvalStatus = APPROVAL_STATUS.APPROVED,
  membershipStatus = MEMBERSHIP_STATUS.ACTIVE,
} = {}) {
  if (approvalStatus === APPROVAL_STATUS.PENDING) {
    return {
      allowed: false,
      stateKey: APPROVAL_STATUS.PENDING,
      code: 'APPROVAL_PENDING',
      message:
        'درخواست عضویت شما هنوز در انتظار بررسی و تأیید مدیر سیستم است. پس از تأیید، امکان ورود به پنل فعال خواهد شد.',
    };
  }

  if (approvalStatus === APPROVAL_STATUS.REJECTED) {
    return {
      allowed: false,
      stateKey: APPROVAL_STATUS.REJECTED,
      code: 'APPROVAL_REJECTED',
      message:
        'درخواست عضویت شما تأیید نشده است. جهت بررسی علت رد درخواست، جزئیات وضعیت حساب را مشاهده کنید.',
    };
  }

  if (membershipStatus === MEMBERSHIP_STATUS.SUSPENDED) {
    return {
      allowed: false,
      stateKey: MEMBERSHIP_STATUS.SUSPENDED,
      code: 'MEMBERSHIP_SUSPENDED',
      message:
        'عضویت شما به حالت تعلیق (SUSPENDED) درآمده و دسترسی به داشبورد محدود شده است. لطفاً با پشتیبانی پیوند تماس بگیرید.',
    };
  }

  if (membershipStatus === MEMBERSHIP_STATUS.INACTIVE) {
    return {
      allowed: false,
      stateKey: MEMBERSHIP_STATUS.INACTIVE,
      code: 'MEMBERSHIP_INACTIVE',
      message:
        'وضعیت عضویت حساب شما غیرفعال (INACTIVE) است و امکان ورود به داشبورد وجود ندارد. جهت فعال‌سازی با پشتیبانی پیوند تماس بگیرید.',
    };
  }

  return {
    allowed: true,
    stateKey: APPROVAL_STATUS.APPROVED,
    code: 'OK',
    message: '',
  };
}

/**
 * Validates the registration fields aligned with Django User + MemberProfile:
 * firstName, lastName, phone, password, confirmPassword, and optional referralCode.
 */
export function validateMemberRegistrationForm(values) {
  const errors = {};
  const firstName = String(values.firstName || '').trim();
  const lastName = String(values.lastName || '').trim();
  const phone = normalizeAuthIdentifier(values.phone);
  const password = String(values.password || '');
  const confirmPassword = String(values.confirmPassword || '');

  if (!firstName) {
    errors.firstName = 'نام خود را وارد کنید.';
  } else if (firstName.length < 2) {
    errors.firstName = 'نام باید حداقل ۲ کاراکتر باشد.';
  }

  if (!lastName) {
    errors.lastName = 'نام خانوادگی خود را وارد کنید.';
  } else if (lastName.length < 2) {
    errors.lastName = 'نام خانوادگی باید حداقل ۲ کاراکتر باشد.';
  }

  if (!phone) {
    errors.phone = 'شماره موبایل خود را وارد کنید.';
  } else if (!isValidIranMobile(phone)) {
    errors.phone = 'شماره موبایل معتبر ۱۱ رقمی با پیشوند 09 وارد کنید (مثال: 09123487612).';
  }

  if (!password) {
    errors.password = 'رمز عبور را وارد کنید.';
  } else if (!isPasswordStrongEnough(password)) {
    errors.password = 'رمز عبور باید تمام الزامات امنیتی زیر را برآورده کند.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'تکرار رمز عبور را وارد کنید.';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'تکرار رمز عبور با رمز عبور مطابقت ندارد.';
  }

  return errors;
}

