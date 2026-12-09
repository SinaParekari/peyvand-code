/**
 * Isolated frontend-only mock authentication service for PEYVAND UI demonstration.
 * Designed so every method can later be replaced with real Django REST API calls.
 */
import {
  USER_ROLES,
  getRoleDashboardRoute,
  normalizeAuthIdentifier,
} from '../utils/authValidators.js';

export const DEMO_AUTH_ACCOUNTS = [
  {
    id: 'demo-member',
    username: 'sara.mohammadi',
    phone: '09123487612',
    password: 'Password123',
    fullName: 'سارا محمدی',
    role: USER_ROLES.MEMBER,
    status: 'ACTIVE',
    roleShortLabel: 'عضو (MEMBER)',
  },
  {
    id: 'demo-super-admin',
    username: 'admin.peyvand',
    phone: '09121000001',
    password: 'Password123',
    fullName: 'امیرحسین راد',
    role: USER_ROLES.SUPER_ADMIN,
    status: 'ACTIVE',
    roleShortLabel: 'مدیر ارشد (SUPER_ADMIN)',
  },
  {
    id: 'demo-manager',
    username: 'manager.ops',
    phone: '09121000002',
    password: 'Password123',
    fullName: 'نگار فرهادی',
    role: USER_ROLES.MANAGER,
    status: 'ACTIVE',
    roleShortLabel: 'مدیر (MANAGER)',
  },
  {
    id: 'demo-operator',
    username: 'operator.desk',
    phone: '09121000003',
    password: 'Password123',
    fullName: 'حامد سلیمانی',
    role: USER_ROLES.OPERATOR,
    status: 'ACTIVE',
    roleShortLabel: 'اپراتور (OPERATOR)',
  },
  {
    id: 'demo-disabled',
    username: 'inactive.member',
    phone: '09120000000',
    password: 'Password123',
    fullName: 'کاربر غیرفعال نمونه',
    role: USER_ROLES.MEMBER,
    status: 'DISABLED',
    roleShortLabel: 'حساب غیرفعال',
  },
];

const SIMULATED_DELAY_MS = 380;

function delay(ms = SIMULATED_DELAY_MS) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const authService = {
  async login({ identifier, password, rememberMe = false }, { skipDelay = false } = {}) {
    if (!skipDelay) await delay();

    const normalized = normalizeAuthIdentifier(identifier).toLowerCase();
    const matched = DEMO_AUTH_ACCOUNTS.find(
      (acc) => acc.username.toLowerCase() === normalized || acc.phone === normalized
    );

    if (!matched || matched.password !== password) {
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        message: 'نام کاربری، شماره موبایل یا رمز عبور نادرست است. لطفاً مجدداً بررسی کنید.',
      };
    }

    if (matched.status !== 'ACTIVE') {
      return {
        ok: false,
        code: 'ACCOUNT_DISABLED',
        message:
          'حساب کاربری شما در حال حاضر غیرفعال یا مسدود شده است. جهت پیگیری با پشتیبانی رسمی پیوند تماس بگیرید.',
      };
    }

    return {
      ok: true,
      user: {
        id: matched.id,
        username: matched.username,
        phone: matched.phone,
        fullName: matched.fullName,
        role: matched.role,
        rememberMe: Boolean(rememberMe),
      },
      redirectTo: getRoleDashboardRoute(matched.role),
    };
  },

  async requestPasswordRecovery({ phone }, { skipDelay = false } = {}) {
    if (!skipDelay) await delay();
    const cleaned = normalizeAuthIdentifier(phone);
    return {
      ok: true,
      phone: cleaned,
      maskedPhone: `${cleaned.slice(0, 4)}***${cleaned.slice(-3)}`,
      message:
        'در صورت وجود حساب کاربری مرتبط با این شماره، دستورالعمل بازیابی رمز عبور به شماره ثبت‌شده ارسال خواهد شد.',
    };
  },

  async resetPassword({ newPassword, token = 'demo-reset-token' }, { skipDelay = false } = {}) {
    if (!skipDelay) await delay();
    if (!newPassword || !token) {
      return {
        ok: false,
        code: 'INVALID_RESET_REQUEST',
        message: 'درخواست بازنشانی رمز عبور معتبر نیست.',
      };
    }
    return {
      ok: true,
      message:
        'بازنشانی رمز عبور در حالت شبیه‌سازی با موفقیت انجام شد. اکنون می‌توانید با رمز عبور جدید وارد شوید.',
    };
  },

  async changePassword({ currentPassword, newPassword }, { skipDelay = false } = {}) {
    if (!skipDelay) await delay();

    // Allow realistic testing of wrong current password error state
    if (currentPassword === 'wrong' || currentPassword === 'Wrong123') {
      return {
        ok: false,
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'رمز عبور فعلی واردشده صحیح نیست.',
      };
    }

    if (!newPassword) {
      return {
        ok: false,
        code: 'INVALID_NEW_PASSWORD',
        message: 'رمز عبور جدید معتبر نیست.',
      };
    }

    return {
      ok: true,
      message:
        'تغییر رمز عبور در محیط نمایشی ثبت شد. پس از اتصال به سرور Django، رمز عبور جدید در حساب شما اعمال خواهد شد.',
    };
  },
};
