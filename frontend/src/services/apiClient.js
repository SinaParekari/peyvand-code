import axios from 'axios';

export const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api';

const ACCESS_TOKEN_KEY = 'peyvand_access_token';
const REFRESH_TOKEN_KEY = 'peyvand_refresh_token';
const STORAGE_MODE_KEY = 'peyvand_token_storage_mode';

let authFailureHandler = null;

export function setAuthFailureHandler(handler) {
  authFailureHandler = handler;
}

function getStorageForMode(mode) {
  if (typeof window === 'undefined') return null;
  return mode === 'session' ? window.sessionStorage : window.localStorage;
}

export function getAccessToken() {
  if (typeof window === 'undefined') return null;
  return (
    window.localStorage.getItem(ACCESS_TOKEN_KEY) ||
    window.sessionStorage.getItem(ACCESS_TOKEN_KEY)
  );
}

export function getRefreshToken() {
  if (typeof window === 'undefined') return null;
  return (
    window.localStorage.getItem(REFRESH_TOKEN_KEY) ||
    window.sessionStorage.getItem(REFRESH_TOKEN_KEY)
  );
}

export function getStoredTokenMode() {
  if (typeof window === 'undefined') return 'local';
  const explicit =
    window.localStorage.getItem(STORAGE_MODE_KEY) ||
    window.sessionStorage.getItem(STORAGE_MODE_KEY);
  if (explicit === 'session' || explicit === 'local') return explicit;
  if (window.sessionStorage.getItem(REFRESH_TOKEN_KEY)) return 'session';
  return 'local';
}

export function setTokens({ access, refresh }, rememberMe = true) {
  if (typeof window === 'undefined') return;
  const mode = rememberMe ? 'local' : 'session';
  const target = getStorageForMode(mode);
  const other = getStorageForMode(rememberMe ? 'session' : 'local');

  other.removeItem(ACCESS_TOKEN_KEY);
  other.removeItem(REFRESH_TOKEN_KEY);
  other.removeItem(STORAGE_MODE_KEY);

  if (access) {
    target.setItem(ACCESS_TOKEN_KEY, access);
  }
  if (refresh) {
    target.setItem(REFRESH_TOKEN_KEY, refresh);
  }
  target.setItem(STORAGE_MODE_KEY, mode);
}

export function clearTokens() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  window.localStorage.removeItem(STORAGE_MODE_KEY);
  window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  window.sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  window.sessionStorage.removeItem(STORAGE_MODE_KEY);
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token && !config.skipAuth) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let pendingQueue = [];

function processQueue(error, newAccessToken = null) {
  pendingQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(newAccessToken);
    }
  });
  pendingQueue = [];
}

function isAuthEndpoint(url = '') {
  return (
    url.includes('/auth/token/') ||
    url.includes('/auth/token/refresh/') ||
    url === '/members/' ||
    url.endsWith('/members/')
  );
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;

    if (
      status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      originalRequest.skipAuthRefresh ||
      isAuthEndpoint(originalRequest.url || '')
    ) {
      return Promise.reject(error);
    }

    const refreshToken = getRefreshToken();
    if (!refreshToken) {
      clearTokens();
      if (authFailureHandler) authFailureHandler();
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        pendingQueue.push({ resolve, reject });
      }).then((newAccessToken) => {
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return apiClient(originalRequest);
      });
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const refreshResponse = await axios.post(
        `${API_BASE_URL}/auth/token/refresh/`,
        { refresh: refreshToken },
        {
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          timeout: 15000,
        }
      );

      const newAccess = refreshResponse.data?.access;
      const newRefresh = refreshResponse.data?.refresh || refreshToken;

      if (!newAccess) {
        throw new Error('Refresh response did not include an access token.');
      }

      const rememberMe = getStoredTokenMode() !== 'session';
      setTokens({ access: newAccess, refresh: newRefresh }, rememberMe);
      processQueue(null, newAccess);

      originalRequest.headers = originalRequest.headers || {};
      originalRequest.headers.Authorization = `Bearer ${newAccess}`;
      return apiClient(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError, null);
      clearTokens();
      if (authFailureHandler) authFailureHandler();
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);

function translateDrfMessage(message) {
  const msg = String(message || '').trim();
  if (!msg) return '';

  const exactMap = {
    'No active account found with the given credentials':
      'شماره موبایل یا رمز عبور نادرست است یا حساب کاربری فعال نیست.',
    'This phone number is already registered.':
      'این شماره موبایل قبلاً در سامانه ثبت شده است. لطفاً از صفحه ورود اقدام کنید.',
    'Enter a valid phone number.':
      'شماره موبایل واردشده معتبر نیست (مثال: 09123487612).',
    'Passwords do not match.':
      'تکرار رمز عبور با رمز عبور مطابقت ندارد.',
    'Invalid referral code.':
      'کد معرف واردشده معتبر نیست.',
    'Sponsor must be an approved member.':
      'حساب معرف واردشده هنوز تأیید نشده است.',
    'Sponsor must have an active membership.':
      'عضویت معرف واردشده در حال حاضر فعال نیست.',
    'Sponsor does not exist.':
      'معرف انتخاب‌شده در سامانه یافت نشد.',
    'Current password is incorrect.':
      'رمز عبور فعلی واردشده صحیح نیست.',
    'New password must be different.':
      'رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد.',
    'This field may not be blank.':
      'تکمیل این فیلد الزامی است.',
    'This field is required.':
      'تکمیل این فیلد الزامی است.',
    'Postal code must contain exactly 10 digits.':
      'کد پستی باید دقیقاً ۱۰ رقم باشد.',
    'Customer not found.':
      'مشتری مورد نظر یافت نشد.',
    'You do not have permission to access this customer.':
      'شما اجازه دسترسی به اطلاعات این مشتری را ندارید.',
    'Your membership is not active or approved.':
      'عضویت شما هنوز تأیید نشده یا غیرفعال است.',
    'Order not found.':
      'سفارش مورد نظر یافت نشد.',
    'Order must contain at least one item.':
      'سفارش باید حداقل شامل یک محصول باشد.',
    'Cancellation reason is required.':
      'وارد کردن دلیل لغو سفارش الزامی است.',
    'Product does not exist or is inactive.':
      'محصول انتخاب‌شده در دسترس نیست یا غیرفعال است.',
    'This product already exists in the order.':
      'هر محصول فقط یک بار می‌تواند در سفارش ثبت شود.',
    'Invalid payment method.':
      'روش پرداخت انتخاب‌شده معتبر نیست.',
    'Wallet not found.':
      'کیف پول عضو یافت نشد.',
    'Wallet is not active.':
      'کیف پول شما در حال حاضر غیرفعال است.',
    'Wallet is inactive.':
      'کیف پول شما در حال حاضر غیرفعال است.',
    'Member wallet is inactive.':
      'کیف پول شما در حال حاضر غیرفعال است.',
    'Member wallet does not exist.':
      'کیف پول عضو یافت نشد.',
    'Insufficient wallet balance.':
      'موجودی کیف پول شما برای پرداخت قیمت عضو این سفارش کافی نیست.',
    'Could not initiate payment.':
      'امکان ایجاد درخواست پرداخت در درگاه زیبال وجود ندارد.',
    'Payment status is being checked.':
      'وضعیت پرداخت در حال بررسی است. لطفاً چند لحظه بعد سابقه شارژ را بررسی کنید.',
    'Payment verification could not be completed.':
      'تأیید تراکنش پرداخت با درگاه انجام نشد.',
    'Missing Zibal trackId.':
      'شناسه پیگیری درگاه زیبال (trackId) در درخواست موجود نیست.',
    'Invalid Zibal trackId.':
      'شناسه پیگیری درگاه زیبال (trackId) نامعتبر است.',
    'Payment attempt not found.':
      'رکورد تلاش پرداخت مرتبط با این شناسه یافت نشد.',
    'Payment is not pending.':
      'این تراکنش در وضعیت در انتظار پرداخت قرار ندارد.',
    'Gateway callback does not indicate success.':
      'پرداخت در درگاه زیبال تکمیل نشده یا لغو شده است.',
    'Payment successfully completed.':
      'پرداخت با موفقیت تأیید و مبلغ به کیف پول شما واریز شد.',
    'You must register an IBAN before requesting a payout.':
      'پیش از ثبت درخواست برداشت، باید شماره شبای بانکی (IBAN) در پروفایل عضویت شما ثبت شده باشد.',
    'Insufficient available wallet balance.':
      'موجودی قابل برداشت کیف پول شما برای این مبلغ کافی نیست.',
    'No active MLM configuration was found.':
      'تنظیمات فعال سیستم برای حداقل مبلغ برداشت یافت نشد.',
    'Payout amount must be greater than zero.':
      'مبلغ درخواست برداشت باید بیشتر از صفر باشد.',
    'Invalid payout amount.':
      'مبلغ واردشده برای برداشت نامعتبر است.',
    'You can only create payout requests for yourself.':
      'ثبت درخواست برداشت فقط برای حساب کاربری خودتان مجاز است.',
  };

  if (exactMap[msg]) return exactMap[msg];

  const lower = msg.toLowerCase();
  if (lower.startsWith('minimum payout amount is')) {
    const numPart = msg.replace(/[^0-9.]/g, '');
    return numPart
      ? `حداقل مبلغ مجاز برای درخواست برداشت ${Number(numPart).toLocaleString('en-US')} است.`
      : 'مبلغ واردشده کمتر از حداقل مجاز برداشت است.';
  }
  if (lower.includes('cannot change order status')) {
    return 'در وضعیت فعلی سفارش امکان انجام این تغییر وجود ندارد.';
  }
  if (lower.includes('already exists') && lower.includes('phone')) {
    return 'مشتری با این شماره موبایل قبلاً ثبت شده است.';
  }
  if (lower.includes('postal code')) {
    return 'کد پستی باید دقیقاً ۱۰ رقم باشد.';
  }
  if (lower.includes('valid email')) {
    return 'فرمت ایمیل واردشده معتبر نیست.';
  }
  if (lower.includes('too short')) {
    return 'رمز عبور واردشده کوتاه‌تر از حد مجاز است (حداقل ۸ کاراکتر).';
  }
  if (lower.includes('too common')) {
    return 'این رمز عبور بسیار رایج است. لطفاً رمز عبور قوی‌تری انتخاب کنید.';
  }
  if (lower.includes('entirely numeric')) {
    return 'رمز عبور نباید فقط شامل عدد باشد.';
  }
  if (lower.includes('too similar')) {
    return 'رمز عبور نباید بیش از حد شبیه اطلاعات کاربری شما باشد.';
  }
  if (lower.includes('maximum hierarchy depth')) {
    return 'امکان ثبت‌نام زیرمجموعه این معرف وجود ندارد (حداکثر عمق شبکه تکمیل شده است).';
  }
  if (lower.includes('request was throttled')) {
    const secMatch = msg.match(/(\d+)\s*second/i);
    if (secMatch) {
      return `تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً ${secMatch[1]} ثانیه دیگر دوباره تلاش کنید.`;
    }
    return 'تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.';
  }
  if (lower.includes('valid phone')) {
    return 'شماره موبایل واردشده معتبر نیست (مثال: 09123487612).';
  }

  return msg;
}

/**
 * Normalizes a DRF error response into a general message and mapped field errors.
 */
export function parseApiError(error, fieldMap = {}, fallbackMessage = 'خطایی در ارتباط با سرور رخ داد.') {
  if (!error?.response) {
    return {
      status: 0,
      message: 'امکان برقراری ارتباط با سرور وجود ندارد. لطفاً از روشن بودن بک‌اند Django مطمئن شوید.',
      fieldErrors: {},
    };
  }

  const { status, data } = error.response;
  const fieldErrors = {};
  let generalMessage = '';

  if (typeof data === 'string') {
    generalMessage = translateDrfMessage(data);
  } else if (Array.isArray(data)) {
    generalMessage = data.map(translateDrfMessage).filter(Boolean).join(' ');
  } else if (data && typeof data === 'object') {
    if (typeof data.detail === 'string') {
      generalMessage = translateDrfMessage(data.detail);
    }

    Object.entries(data).forEach(([key, value]) => {
      if (key === 'detail') return;
      const text = Array.isArray(value)
        ? value.map(translateDrfMessage).filter(Boolean).join(' ')
        : translateDrfMessage(value);
      if (!text) return;

      if (key === 'non_field_errors') {
        generalMessage = generalMessage ? `${generalMessage} ${text}` : text;
        return;
      }

      const mappedKey = fieldMap[key] || key;
      fieldErrors[mappedKey] = text;
    });

    if (!generalMessage && Object.keys(fieldErrors).length === 1) {
      generalMessage = Object.values(fieldErrors)[0];
    }
  }

  return {
    status,
    message: generalMessage || fallbackMessage,
    fieldErrors,
  };
}
