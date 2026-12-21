/**
 * Payout Request API service connected to Django REST Framework (`Payment` app).
 *
 * Endpoints:
 * - GET  /api/payment/payouts/?page=<n>  (PayoutRequestListCreateView)
 * - POST /api/payment/payouts/           (PayoutRequestListCreateView — `{ amount }`, IBAN read from MemberProfile)
 * - GET  /api/payment/payouts/<int:pk>/  (PayoutRequestDetailView)
 */
import { apiClient, parseApiError } from './apiClient.js';
import { formatJalaliDate, formatJalaliDateTime } from '../utils/formatters.js';

const PAYOUT_FIELD_MAP = {
  amount: 'amount',
};

function buildPayoutTimeline(item) {
  const history = [
    {
      status: 'PENDING',
      label: 'ثبت درخواست برداشت توسط عضو',
      date: formatJalaliDateTime(item.created_at),
    },
  ];

  if (item.status === 'REJECTED') {
    history.push({
      status: 'REJECTED',
      label: item.rejection_reason
        ? `رد درخواست توسط واحد مالی: ${item.rejection_reason}`
        : 'درخواست توسط واحد مالی رد شد',
      date: formatJalaliDateTime(item.reviewed_at || item.updated_at),
    });
    return history;
  }

  if (item.reviewed_at || ['APPROVED', 'PAID', 'FAILED'].includes(item.status)) {
    history.push({
      status: 'APPROVED',
      label: 'تأیید درخواست و کسر مبلغ از کیف پول',
      date: formatJalaliDateTime(item.reviewed_at || item.updated_at),
    });
  }

  if (item.status === 'PAID') {
    history.push({
      status: 'PAID',
      label: item.payment_tracking_code
        ? `واریز بانکی انجام شد (کد پیگیری: ${item.payment_tracking_code})`
        : 'واریز بانکی انجام شد',
      date: formatJalaliDateTime(item.paid_at || item.updated_at),
    });
  } else if (item.status === 'FAILED') {
    history.push({
      status: 'FAILED',
      label: item.failed_reason
        ? `واریز بانکی ناموفق (مبلغ به کیف پول برگشت داده شد): ${item.failed_reason}`
        : 'واریز بانکی ناموفق (مبلغ به کیف پول برگشت داده شد)',
      date: formatJalaliDateTime(item.failed_at || item.updated_at),
    });
  }

  return history;
}

export function normalizePayout(item) {
  if (!item) return null;
  return {
    id: String(item.id),
    amount: Number(item.amount ?? 0),
    iban: item.iban || '',
    sheba: item.iban || '',
    status: item.status || 'PENDING',
    paymentTrackingCode: item.payment_tracking_code || '',
    externalReference: item.payment_tracking_code || '',
    rejectionReason: item.rejection_reason || '',
    failedReason: item.failed_reason || '',
    requestedAt: formatJalaliDate(item.created_at),
    createdAt: formatJalaliDateTime(item.created_at),
    createdAtRaw: item.created_at || '',
    reviewedAt: item.reviewed_at ? formatJalaliDateTime(item.reviewed_at) : null,
    paidAt: item.paid_at ? formatJalaliDate(item.paid_at) : null,
    paidAtTime: item.paid_at ? formatJalaliDateTime(item.paid_at) : null,
    failedAt: item.failed_at ? formatJalaliDateTime(item.failed_at) : null,
    updatedAt: item.updated_at ? formatJalaliDateTime(item.updated_at) : null,
    statusHistory: buildPayoutTimeline(item),
  };
}

export const payoutApiService = {
  async listPayouts({ page = 1 } = {}) {
    try {
      const response = await apiClient.get('/payment/payouts/', {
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
        results: results.map(normalizePayout),
      };
    } catch (error) {
      const parsed = parseApiError(error, PAYOUT_FIELD_MAP, 'خطا در دریافت درخواست‌های برداشت.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async listAllPayouts(maxPages = 20) {
    const all = [];
    let page = 1;

    while (page <= maxPages) {
      const res = await payoutApiService.listPayouts({ page });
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

  async getPayoutDetail(payoutId) {
    try {
      const response = await apiClient.get(`/payment/payouts/${payoutId}/`);
      return {
        ok: true,
        payout: normalizePayout(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(error, PAYOUT_FIELD_MAP, 'خطا در دریافت جزئیات درخواست برداشت.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async createPayout(amount) {
    try {
      const response = await apiClient.post('/payment/payouts/', {
        amount: String(amount),
      });
      return {
        ok: true,
        payout: normalizePayout(response.data),
        message: response.data?.message || 'درخواست برداشت با موفقیت ثبت شد.',
      };
    } catch (error) {
      const parsed = parseApiError(
        error,
        PAYOUT_FIELD_MAP,
        'خطا در ثبت درخواست برداشت. لطفاً موجودی و شماره شبای خود را بررسی کنید.'
      );
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
        fieldErrors: parsed.fieldErrors,
      };
    }
  },
};
