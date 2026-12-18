/**
 * Isolated frontend-only mock authentication & registration service for PEYVAND.
 * Aligned with Django User & MemberProfile models (ApprovalStatus & MembershipStatus)
 * so every method can later be replaced with real Django REST API calls.
 */
import {
  APPROVAL_STATUS,
  MEMBERSHIP_STATUS,
  USER_ROLES,
  evaluateMemberAccess,
  getRoleDashboardRoute,
  normalizeAuthIdentifier,
} from '../utils/authValidators.js';

export const DEMO_REFERRERS = {
  ABC12345: {
    referralCode: 'ABC12345',
    fullName: 'سارا محمدی',
    city: 'تهران',
    membershipStatus: MEMBERSHIP_STATUS.ACTIVE,
  },
  'PYV-10482': {
    referralCode: 'PYV-10482',
    fullName: 'سارا محمدی',
    city: 'تهران',
    membershipStatus: MEMBERSHIP_STATUS.ACTIVE,
  },
  'PYV-20914': {
    referralCode: 'PYV-20914',
    fullName: 'مهدی کریمی',
    city: 'اصفهان',
    membershipStatus: MEMBERSHIP_STATUS.ACTIVE,
  },
};

export const DEMO_AUTH_ACCOUNTS = [
  {
    id: 'demo-member',
    username: 'sara.mohammadi',
    phone: '09123487612',
    password: 'Password123',
    fullName: 'سارا محمدی',
    role: USER_ROLES.MEMBER,
    approvalStatus: APPROVAL_STATUS.APPROVED,
    membershipStatus: MEMBERSHIP_STATUS.ACTIVE,
    roleShortLabel: 'عضو فعال (MEMBER)',
  },
  {
    id: 'demo-super-admin',
    username: 'admin.peyvand',
    phone: '09121000001',
    password: 'Password123',
    fullName: 'امیرحسین راد',
    role: USER_ROLES.SUPER_ADMIN,
    approvalStatus: APPROVAL_STATUS.APPROVED,
    membershipStatus: MEMBERSHIP_STATUS.ACTIVE,
    roleShortLabel: 'مدیر ارشد (SUPER_ADMIN)',
  },
  {
    id: 'demo-manager',
    username: 'manager.ops',
    phone: '09121000002',
    password: 'Password123',
    fullName: 'نگار فرهادی',
    role: USER_ROLES.MANAGER,
    approvalStatus: APPROVAL_STATUS.APPROVED,
    membershipStatus: MEMBERSHIP_STATUS.ACTIVE,
    roleShortLabel: 'مدیر (MANAGER)',
  },
  {
    id: 'demo-operator',
    username: 'operator.desk',
    phone: '09121000003',
    password: 'Password123',
    fullName: 'حامد سلیمانی',
    role: USER_ROLES.OPERATOR,
    approvalStatus: APPROVAL_STATUS.APPROVED,
    membershipStatus: MEMBERSHIP_STATUS.ACTIVE,
    roleShortLabel: 'اپراتور (OPERATOR)',
  },
  {
    id: 'demo-pending',
    username: 'pending.member',
    phone: '09120000001',
    password: 'Password123',
    fullName: 'مریم رضایی',
    role: USER_ROLES.MEMBER,
    approvalStatus: APPROVAL_STATUS.PENDING,
    membershipStatus: MEMBERSHIP_STATUS.INACTIVE,
    referralCode: 'ABC12345',
    referrerName: 'سارا محمدی',
    roleShortLabel: 'در انتظار تأیید (PENDING)',
  },
  {
    id: 'demo-rejected',
    username: 'rejected.member',
    phone: '09120000002',
    password: 'Password123',
    fullName: 'رضا کاظمی',
    role: USER_ROLES.MEMBER,
    approvalStatus: APPROVAL_STATUS.REJECTED,
    membershipStatus: MEMBERSHIP_STATUS.INACTIVE,
    rejectionReason:
      'اطلاعات تماس واردشده با سوابق احراز هویت شبکه تطابق نداشت. لطفاً پس از هماهنگی با معرف خود مجدداً اقدام کنید.',
    reviewedAt: '۱۴۰۵/۰۹/۱۸',
    referralCode: 'ABC12345',
    referrerName: 'سارا محمدی',
    roleShortLabel: 'رد شده (REJECTED)',
  },
  {
    id: 'demo-inactive',
    username: 'inactive.member',
    phone: '09120000000',
    password: 'Password123',
    fullName: 'کاربر غیرفعال نمونه',
    role: USER_ROLES.MEMBER,
    approvalStatus: APPROVAL_STATUS.APPROVED,
    membershipStatus: MEMBERSHIP_STATUS.INACTIVE,
    roleShortLabel: 'غیرفعال (INACTIVE)',
  },
  {
    id: 'demo-suspended',
    username: 'suspended.member',
    phone: '09120000003',
    password: 'Password123',
    fullName: 'حساب تعلیق‌شده نمونه',
    role: USER_ROLES.MEMBER,
    approvalStatus: APPROVAL_STATUS.APPROVED,
    membershipStatus: MEMBERSHIP_STATUS.SUSPENDED,
    roleShortLabel: 'تعلیق شده (SUSPENDED)',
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

    if (matched.role === USER_ROLES.MEMBER) {
      const access = evaluateMemberAccess({
        approvalStatus: matched.approvalStatus,
        membershipStatus: matched.membershipStatus,
      });

      if (!access.allowed) {
        return {
          ok: false,
          code: access.code,
          stateKey: access.stateKey,
          approvalStatus: matched.approvalStatus,
          membershipStatus: matched.membershipStatus,
          rejectionReason: matched.rejectionReason || '',
          reviewedAt: matched.reviewedAt || '',
          message: access.message,
          statusPayload: {
            fullName: matched.fullName,
            phone: matched.phone,
            referralCode: matched.referralCode || '',
            referrerName: matched.referrerName || '',
            approvalStatus: matched.approvalStatus,
            membershipStatus: matched.membershipStatus,
            rejectionReason: matched.rejectionReason || '',
            reviewedAt: matched.reviewedAt || '',
          },
          redirectTo: '/registration/pending',
        };
      }
    }

    return {
      ok: true,
      user: {
        id: matched.id,
        username: matched.username,
        phone: matched.phone,
        fullName: matched.fullName,
        role: matched.role,
        approvalStatus: matched.approvalStatus,
        membershipStatus: matched.membershipStatus,
        rememberMe: Boolean(rememberMe),
      },
      redirectTo: getRoleDashboardRoute(matched.role),
    };
  },

  async validateReferralCode(rawCode, { skipDelay = false } = {}) {
    if (!skipDelay) await delay(220);

    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) {
      return {
        ok: true,
        empty: true,
        referrer: null,
      };
    }

    const referrer = DEMO_REFERRERS[code];
    if (!referrer || referrer.membershipStatus !== MEMBERSHIP_STATUS.ACTIVE) {
      return {
        ok: false,
        code: 'REFERRAL_INVALID',
        referralCode: code,
        message:
          'کد معرف واردشده معتبر نیست یا غیرفعال شده است. می‌توانید کد صحیح را وارد کنید یا بدون کد معرف ثبت‌نام نمایید.',
      };
    }

    return {
      ok: true,
      empty: false,
      referrer,
    };
  },

  async registerMember(
    { firstName, lastName, phone, password, referralCode = '' },
    { skipDelay = false } = {}
  ) {
    if (!skipDelay) await delay();

    const cleanedCode = String(referralCode || '').trim().toUpperCase();
    let referrer = null;

    if (cleanedCode) {
      referrer = DEMO_REFERRERS[cleanedCode];
      if (!referrer || referrer.membershipStatus !== MEMBERSHIP_STATUS.ACTIVE) {
        return {
          ok: false,
          code: 'REFERRAL_INVALID',
          message:
            'کد معرف واردشده معتبر نیست. کد معرف را اصلاح کنید یا این فیلد را خالی بگذارید.',
        };
      }
    }

    const cleanedPhone = normalizeAuthIdentifier(phone);
    const duplicate = DEMO_AUTH_ACCOUNTS.find((acc) => acc.phone === cleanedPhone);
    if (duplicate) {
      return {
        ok: false,
        code: 'PHONE_ALREADY_EXISTS',
        message:
          'این شماره موبایل پیش‌تر در سامانه ثبت شده است. در صورت داشتن حساب، از صفحه ورود اقدام کنید.',
      };
    }

    if (!password) {
      return {
        ok: false,
        code: 'INVALID_PASSWORD',
        message: 'رمز عبور معتبر نیست.',
      };
    }

    const trimmedFirst = String(firstName || '').trim();
    const trimmedLast = String(lastName || '').trim();

    return {
      ok: true,
      registration: {
        firstName: trimmedFirst,
        lastName: trimmedLast,
        fullName: `${trimmedFirst} ${trimmedLast}`.trim(),
        phone: cleanedPhone,
        role: USER_ROLES.MEMBER,
        referralCode: referrer ? referrer.referralCode : '',
        referrerName: referrer ? referrer.fullName : '',
        approvalStatus: APPROVAL_STATUS.PENDING,
        membershipStatus: MEMBERSHIP_STATUS.INACTIVE,
        submittedAt: new Intl.DateTimeFormat('fa-IR', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date()),
      },
      redirectTo: '/registration/pending',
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
