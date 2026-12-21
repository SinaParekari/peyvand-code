/**
 * Authentication & Member Registration service connected to the Django REST Framework API.
 *
 * Connected DRF endpoints:
 * - POST   /api/auth/token/            (TokenObtainPairView: phone_number, password -> access, refresh)
 * - POST   /api/auth/token/refresh/    (TokenRefreshView: refresh -> access, rotated refresh)
 * - POST   /api/members/               (MemberRegistrationView: create MemberProfile + User)
 * - GET    /api/auth/me/               (CurrentUserView: authenticated user + member_profile)
 * - PATCH  /api/auth/me/               (CurrentUserView: update first_name, last_name, email, address, city)
 * - POST   /api/auth/change-password/  (ChangePasswordView: old_password, new_password, confirm_password)
 *
 * Endpoints not yet exposed in DRF (kept as graceful stubs):
 * - Referral code pre-validation lookup
 * - Forgot password / Reset password
 * - Server-side refresh token blacklist logout (tokens are cleared client-side)
 */
import {
  APPROVAL_STATUS,
  MEMBERSHIP_STATUS,
  USER_ROLES,
  evaluateMemberAccess,
  formatIranPhoneLocal,
  getRoleDashboardRoute,
  normalizeIranPhoneToE164,
} from '../utils/authValidators.js';
import {
  apiClient,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  parseApiError,
  setTokens,
} from './apiClient.js';

const SIMULATED_DELAY_MS = 320;

function delay(ms = SIMULATED_DELAY_MS) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildFullName(user) {
  const full = `${user?.first_name || ''} ${user?.last_name || ''}`.trim();
  if (full) return full;
  return formatIranPhoneLocal(user?.phone_number || '') || 'کاربر پیوند';
}

export function normalizeApiUser(apiUser) {
  if (!apiUser) return null;
  const mp = apiUser.member_profile || null;
  return {
    id: apiUser.id,
    phone_number: apiUser.phone_number,
    phone: formatIranPhoneLocal(apiUser.phone_number),
    first_name: apiUser.first_name || '',
    last_name: apiUser.last_name || '',
    email: apiUser.email || '',
    fullName: buildFullName(apiUser),
    address: apiUser.address || '',
    city: apiUser.city || '',
    role: apiUser.role,
    member_profile: mp,
    referralCode: mp?.referral_code || '',
    approvalStatus: mp?.approval_status || null,
    membershipStatus: mp?.membership_status || null,
    treeDepth: mp?.tree_depth ?? null,
    iban: mp?.iban || '',
    createdAt: mp?.created_at || null,
  };
}

export const authService = {
  hasStoredSession() {
    return Boolean(getAccessToken() || getRefreshToken());
  },

  async getCurrentUser() {
    const response = await apiClient.get('/auth/me/');
    return normalizeApiUser(response.data);
  },

  async updateCurrentUser(payload) {
    try {
      const body = {
        first_name: payload.first_name,
        last_name: payload.last_name,
        email: payload.email,
        address: payload.address,
        city: payload.city,
      };
      if (Object.prototype.hasOwnProperty.call(payload, 'iban')) {
        const cleanedIban = String(payload.iban ?? '').replace(/\s+/g, '').toUpperCase();
        body.iban = cleanedIban || null;
      }
      const response = await apiClient.patch('/auth/me/', body);
      return {
        ok: true,
        data: response.data,
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در به‌روزرسانی اطلاعات پروفایل.');
      return {
        ok: false,
        message: parsed.message,
        fieldErrors: parsed.fieldErrors,
      };
    }
  },

  async login({ identifier, password, rememberMe = true }) {
    const phone_number = normalizeIranPhoneToE164(identifier);

    try {
      const tokenResponse = await apiClient.post(
        '/auth/token/',
        {
          phone_number,
          password,
        },
        { skipAuth: true, skipAuthRefresh: true }
      );

      const { access, refresh } = tokenResponse.data || {};
      if (!access || !refresh) {
        return {
          ok: false,
          code: 'INVALID_RESPONSE',
          message: 'پاسخ دریافتی از سرور فاقد توکن‌های ورود است.',
        };
      }

      setTokens({ access, refresh }, rememberMe);

      const user = await authService.getCurrentUser();

      if (user?.role === USER_ROLES.MEMBER && user.member_profile) {
        const accessCheck = evaluateMemberAccess({
          approvalStatus: user.member_profile.approval_status,
          membershipStatus: user.member_profile.membership_status,
        });

        if (!accessCheck.allowed) {
          clearTokens();
          return {
            ok: false,
            code: accessCheck.code,
            stateKey: accessCheck.stateKey,
            approvalStatus: user.member_profile.approval_status,
            membershipStatus: user.member_profile.membership_status,
            message: accessCheck.message,
            statusPayload: {
              fullName: user.fullName,
              phone: user.phone,
              referralCode: user.member_profile.referral_code || '',
              approvalStatus: user.member_profile.approval_status,
              membershipStatus: user.member_profile.membership_status,
              submittedAt: user.member_profile.created_at
                ? new Intl.DateTimeFormat('fa-IR', {
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                  }).format(new Date(user.member_profile.created_at))
                : '',
            },
            redirectTo: '/registration/pending',
          };
        }
      }

      return {
        ok: true,
        user,
        redirectTo: getRoleDashboardRoute(user?.role),
      };
    } catch (error) {
      clearTokens();
      const parsed = parseApiError(
        error,
        {
          phone_number: 'identifier',
          password: 'password',
        },
        'شماره موبایل یا رمز عبور نادرست است.'
      );
      return {
        ok: false,
        code: parsed.status === 401 ? 'INVALID_CREDENTIALS' : 'LOGIN_ERROR',
        message: parsed.message,
        fieldErrors: parsed.fieldErrors,
      };
    }
  },

  logout() {
    clearTokens();
  },

  /**
   * DRF currently does not expose a dedicated referral lookup endpoint;
   * referral_code is validated server-side upon POST /api/members/.
   */
  async validateReferralCode(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) {
      return {
        ok: true,
        empty: true,
        unverified: false,
        referrer: null,
      };
    }

    return {
      ok: true,
      empty: false,
      unverified: true,
      referralCode: code,
      referrer: null,
    };
  },

  async registerMember({
    firstName,
    lastName,
    phone,
    password,
    confirmPassword,
    referralCode = '',
    email = '',
    iban = '',
  }) {
    const cleanedPhone = normalizeIranPhoneToE164(phone);
    const cleanedCode = String(referralCode || '').trim().toUpperCase();

    const payload = {
      first_name: String(firstName || '').trim(),
      last_name: String(lastName || '').trim(),
      phone_number: cleanedPhone,
      password,
      confirm_password: confirmPassword ?? password,
    };

    if (email && String(email).trim()) {
      payload.email = String(email).trim();
    }
    if (iban && String(iban).trim()) {
      payload.iban = String(iban).trim().toUpperCase();
    }
    if (cleanedCode) {
      payload.referral_code = cleanedCode;
    }

    try {
      const response = await apiClient.post('/members/', payload, {
        skipAuth: true,
        skipAuthRefresh: true,
      });

      const member = response.data?.member || {};
      const fullName = `${member.first_name || payload.first_name} ${
        member.last_name || payload.last_name
      }`.trim();

      // New members start as PENDING approval, so do NOT store returned tokens
      // as an active dashboard session yet.
      clearTokens();

      return {
        ok: true,
        registration: {
          id: member.id,
          firstName: member.first_name || payload.first_name,
          lastName: member.last_name || payload.last_name,
          fullName,
          phone: formatIranPhoneLocal(member.phone_number || cleanedPhone),
          role: USER_ROLES.MEMBER,
          referralCode: member.referral_code || '',
          usedReferralCode: cleanedCode,
          approvalStatus: member.approval_status || APPROVAL_STATUS.PENDING,
          membershipStatus: member.membership_status || MEMBERSHIP_STATUS.ACTIVE,
          submittedAt: member.created_at
            ? new Intl.DateTimeFormat('fa-IR', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
              }).format(new Date(member.created_at))
            : new Intl.DateTimeFormat('fa-IR', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
              }).format(new Date()),
        },
        redirectTo: '/registration/pending',
      };
    } catch (error) {
      const parsed = parseApiError(
        error,
        {
          first_name: 'firstName',
          last_name: 'lastName',
          phone_number: 'phone',
          password: 'password',
          confirm_password: 'confirmPassword',
          referral_code: 'referralCode',
          email: 'email',
          iban: 'iban',
        },
        'خطا در ثبت درخواست عضویت. لطفاً اطلاعات را بررسی کنید.'
      );

      const isReferralError =
        Boolean(parsed.fieldErrors.referralCode) ||
        parsed.message.includes('معرف') ||
        parsed.message.toLowerCase().includes('sponsor') ||
        parsed.message.toLowerCase().includes('referral');

      return {
        ok: false,
        code: isReferralError ? 'REFERRAL_INVALID' : 'REGISTRATION_ERROR',
        message: parsed.message,
        fieldErrors: parsed.fieldErrors,
      };
    }
  },

  async changePassword({ currentPassword, newPassword, confirmPassword }) {
    try {
      const response = await apiClient.post('/auth/change-password/', {
        old_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword ?? newPassword,
      });

      return {
        ok: true,
        message:
          response.data?.detail === 'Password changed successfully.'
            ? 'رمز عبور شما با موفقیت تغییر یافت.'
            : response.data?.detail || 'رمز عبور شما با موفقیت تغییر یافت.',
      };
    } catch (error) {
      const parsed = parseApiError(
        error,
        {
          old_password: 'currentPassword',
          new_password: 'newPassword',
          confirm_password: 'confirmPassword',
        },
        'خطا در تغییر رمز عبور. لطفاً اطلاعات واردشده را بررسی کنید.'
      );
      return {
        ok: false,
        code: 'CHANGE_PASSWORD_ERROR',
        message: parsed.message,
        fieldErrors: parsed.fieldErrors,
      };
    }
  },

  // --- Not yet implemented on the Django backend (mock fallback) ---

  async requestPasswordRecovery({ phone }, { skipDelay = false } = {}) {
    if (!skipDelay) await delay();
    const cleaned = formatIranPhoneLocal(phone);
    return {
      ok: true,
      phone: cleaned,
      maskedPhone: `${cleaned.slice(0, 4)}***${cleaned.slice(-3)}`,
      message:
        'سرویس ارسال پیامک بازیابی رمز عبور هنوز در بک‌اند فعال نشده است (پاسخ نمایشی).',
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
        'بازنشانی رمز عبور هنوز در بک‌اند پیاده‌سازی نشده است (پاسخ نمایشی).',
    };
  },
};
