/**
 * Wallet & Zibal Top-Up API service connected to Django REST Framework.
 *
 * Endpoints:
 * - GET  /api/wallet/me/                      (MyWalletView)
 * - GET  /api/wallet/transactions/?page=<n>   (WalletTransactionsView)
 * - GET  /api/wallet/topups/?page=<n>         (WalletTopUpListCreateView)
 * - POST /api/wallet/topups/                  (WalletTopUpListCreateView — creates TopUp + initiates Zibal)
 * - GET  /api/wallet/topups/<int:pk>/         (WalletTopUpDetailView — includes payments[])
 * - GET  /api/wallet/payments/zibal/callback/ (ZibalCallbackView — AllowAny verification endpoint)
 */
import { apiClient, parseApiError } from './apiClient.js';
import { formatJalaliDate, formatJalaliDateTime } from '../utils/formatters.js';

const WALLET_FIELD_MAP = {
  amount: 'amount',
};

export function normalizeWallet(data) {
  if (!data) return null;
  return {
    balance: Number(data.balance ?? 0),
    reservedBalance: Number(data.reserved_balance ?? 0),
    availableBalance: Number(
      data.available_balance ?? Number(data.balance ?? 0) - Number(data.reserved_balance ?? 0)
    ),
    isActive: Boolean(data.is_active ?? true),
  };
}

export function normalizeTopUpPayment(item) {
  if (!item) return null;
  return {
    id: String(item.id),
    paymentMethod: item.payment_method || '',
    payerType: item.payer_type || '',
    amount: Number(item.amount ?? 0),
    status: item.status || 'PENDING',
    provider: item.provider || 'ZIBAL',
    paidAt: item.paid_at ? formatJalaliDateTime(item.paid_at) : null,
    paidAtRaw: item.paid_at || null,
    failureReasonCode: item.failure_reason_code || '',
    failureReasonMessage: item.failure_reason_message || '',
    createdAt: formatJalaliDateTime(item.created_at),
    createdAtRaw: item.created_at || '',
  };
}

export function normalizeTopUpItem(item) {
  if (!item) return null;
  return {
    id: String(item.id),
    referenceCode: item.reference_code || '',
    amount: Number(item.amount ?? 0),
    status: item.status || 'PENDING',
    createdAt: formatJalaliDateTime(item.created_at),
    createdAtDate: formatJalaliDate(item.created_at),
    createdAtRaw: item.created_at || '',
    paidAt: item.paid_at ? formatJalaliDateTime(item.paid_at) : null,
    paidAtRaw: item.paid_at || null,
    payments: Array.isArray(item.payments)
      ? item.payments.map(normalizeTopUpPayment)
      : [],
  };
}

export function normalizeLedgerEntry(item) {
  if (!item) return null;
  return {
    id: String(item.id),
    type: item.entry_type || '',
    amount: Number(item.amount ?? 0),
    balanceAfter: Number(item.balance_after ?? 0),
    sourceType: item.source_type || '',
    sourceId: item.source_id,
    description: item.description || '',
    createdAt: formatJalaliDate(item.created_at),
    createdAtTime: formatJalaliDateTime(item.created_at),
    createdAtRaw: item.created_at || '',
  };
}

export const walletApiService = {
  async getMyWallet() {
    try {
      const response = await apiClient.get('/wallet/me/');
      return {
        ok: true,
        wallet: normalizeWallet(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(error, WALLET_FIELD_MAP, 'خطا در دریافت اطلاعات کیف پول.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async listTransactions({ page = 1 } = {}) {
    try {
      const response = await apiClient.get('/wallet/transactions/', {
        params: { page },
      });
      const data = response.data || {};
      const results = Array.isArray(data.results)
        ? data.results
        : Array.isArray(data)
          ? data
          : [];

      return {
        ok: true,
        count: typeof data.count === 'number' ? data.count : results.length,
        next: data.next || null,
        previous: data.previous || null,
        results: results.map(normalizeLedgerEntry),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت تراکنش‌های کیف پول.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async listAllTransactions(maxPages = 20) {
    const all = [];
    let page = 1;

    while (page <= maxPages) {
      const res = await walletApiService.listTransactions({ page });
      if (!res.ok) return res;
      all.push(...res.results);
      if (!res.next) {
        return {
          ok: true,
          count: res.count,
          results: all,
        };
      }
      page += 1;
    }

    return {
      ok: true,
      count: all.length,
      results: all,
    };
  },

  async listTopUps({ page = 1 } = {}) {
    try {
      const response = await apiClient.get('/wallet/topups/', {
        params: { page },
      });
      const data = response.data || {};
      const results = Array.isArray(data.results)
        ? data.results
        : Array.isArray(data)
          ? data
          : [];

      return {
        ok: true,
        count: typeof data.count === 'number' ? data.count : results.length,
        next: data.next || null,
        previous: data.previous || null,
        results: results.map(normalizeTopUpItem),
      };
    } catch (error) {
      const parsed = parseApiError(error, WALLET_FIELD_MAP, 'خطا در دریافت سوابق شارژ کیف پول.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async listAllTopUps(maxPages = 20) {
    const all = [];
    let page = 1;

    while (page <= maxPages) {
      const res = await walletApiService.listTopUps({ page });
      if (!res.ok) return res;
      all.push(...res.results);
      if (!res.next) {
        return {
          ok: true,
          count: res.count,
          results: all,
        };
      }
      page += 1;
    }

    return {
      ok: true,
      count: all.length,
      results: all,
    };
  },

  async getSummary() {
    try {
      const response = await apiClient.get('/wallet/summary/');
      const data = response.data || {};
      return {
        ok: true,
        summary: {
          balance: Number(data.balance ?? 0),
          reservedBalance: Number(data.reserved_balance ?? 0),
          availableBalance: Number(data.available_balance ?? 0),
          isActive: Boolean(data.is_active),
          totalCommissionCredited: Number(data.total_commission_credited ?? 0),
          totalRetailProfitCredited: Number(data.total_retail_profit_credited ?? 0),
          pendingPayoutsCount: Number(data.pending_payouts_count ?? 0),
          pendingPayoutsTotal: Number(data.pending_payouts_total ?? 0),
        },
      };
    } catch (error) {
      const parsed = parseApiError(error, WALLET_FIELD_MAP, 'خطا در دریافت خلاصه مالی کیف پول.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async getTopUpDetail(topupId) {
    try {
      const response = await apiClient.get(`/wallet/topups/${topupId}/`);
      return {
        ok: true,
        topUp: normalizeTopUpItem(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(error, WALLET_FIELD_MAP, 'خطا در دریافت جزئیات درخواست شارژ.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async createTopUp(amount) {
    try {
      const response = await apiClient.post('/wallet/topups/', {
        amount: String(amount),
      });
      const data = response.data || {};
      return {
        ok: true,
        topupId: String(data.topup_id ?? ''),
        referenceCode: data.reference_code || '',
        amount: Number(data.amount ?? amount),
        paymentUrl: data.payment_url || '',
        message: data.message || 'درخواست شارژ با موفقیت ایجاد شد.',
      };
    } catch (error) {
      const parsed = parseApiError(
        error,
        WALLET_FIELD_MAP,
        'امکان اتصال به درگاه پرداخت زیبال وجود ندارد.'
      );
      return {
        ok: false,
        status: parsed.status,
        topupId: error?.response?.data?.topup_id ? String(error.response.data.topup_id) : '',
        message: parsed.message,
        fieldErrors: parsed.fieldErrors,
      };
    }
  },

  async verifyZibalCallback(queryParams) {
    try {
      const response = await apiClient.get('/wallet/payments/zibal/callback/', {
        params: queryParams,
        skipAuth: true,
        skipAuthRefresh: true,
      });
      const data = response.data || {};
      return {
        ok: Boolean(data.success),
        success: Boolean(data.success),
        message: data.message || (data.success ? 'پرداخت با موفقیت انجام شد.' : 'پرداخت ناموفق بود.'),
      };
    } catch (error) {
      const parsed = parseApiError(
        error,
        {},
        'خطا در تأیید نهایی پرداخت با درگاه زیبال.'
      );
      return {
        ok: false,
        success: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },
};
