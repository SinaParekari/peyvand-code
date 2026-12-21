/**
 * Service for the public customer order payment flow (`PUBLIC_MOCK_LINK`).
 * Customers do NOT have accounts, so all calls use `skipAuth: true` and `skipAuthRefresh: true`.
 *
 * Backend endpoints:
 * - GET  /api/orders/public/<token>/          -> customer-safe order summary (retail prices ONLY)
 * - POST /api/orders/public/<token>/pay/      -> initiates Zibal test payment, returns `{ payment_url, track_id, order_number, amount }`
 * - GET  /api/orders/payments/zibal/callback/ -> verifies Zibal callback, marks order PAID, redirects to React receipt
 *   (retail profit is credited to the member's wallet later when admin marks the order DELIVERED)
 *
 * Preview mock data is strictly limited to `demo-*` tokens (e.g. `/pay/demo-order`, `/pay/demo-paid`, `/pay/demo-cancelled`).
 */
import { apiClient, parseApiError } from './apiClient.js';
import { formatIranPhoneLocal } from '../utils/authValidators.js';
import { formatJalaliDateTime } from '../utils/formatters.js';

const PREVIEW_ORDERS = {
  'demo-order': {
    order_number: 'ORD-DEMO-1405-0842',
    status: 'PENDING',
    recipient_name: 'مریم حسینی',
    recipient_phone: '+989123456789',
    shipping_address: 'تهران، سعادت‌آباد، بلوار دریا، خیابان صراف‌ها، پلاک ۱۸، واحد ۶',
    shipping_postal_code: '1998745123',
    total_retail_price: '980000.00',
    tracking_code: null,
    created_at: '2026-12-21T07:30:00Z',
    paid_at: null,
    items: [
      {
        id: 1,
        name: 'کرم مرطوب‌کننده',
        sku: 'PEY-CRM-001',
        quantity: 2,
        unit_retail_price: '300000.00',
        total_retail_price: '600000.00',
      },
      {
        id: 2,
        name: 'کرم ضدآفتاب',
        sku: 'PEY-SUN-001',
        quantity: 1,
        unit_retail_price: '380000.00',
        total_retail_price: '380000.00',
      },
    ],
  },
  'demo-paid': {
    order_number: 'ORD-DEMO-1405-0819',
    status: 'PAID',
    recipient_name: 'علی رضایی',
    recipient_phone: '+989127778899',
    shipping_address: 'اصفهان، خیابان چهارباغ بالا، مجتمع بهار، واحد ۴',
    shipping_postal_code: '8173945210',
    total_retail_price: '440000.00',
    tracking_code: 'TRK-DEMO-1405-0819',
    created_at: '2026-12-18T10:15:00Z',
    paid_at: '2026-12-18T10:28:00Z',
    items: [
      {
        id: 1,
        name: 'شامپو تقویتی',
        sku: 'PEY-SHP-001',
        quantity: 2,
        unit_retail_price: '220000.00',
        total_retail_price: '440000.00',
      },
    ],
  },
  'demo-cancelled': {
    order_number: 'ORD-DEMO-1405-0804',
    status: 'CANCELLED',
    recipient_name: 'نگار فرهادی',
    recipient_phone: '+989351112233',
    shipping_address: 'شیراز، بلوار چمران، کوچه ۱۲، پلاک ۹',
    shipping_postal_code: '7194682510',
    total_retail_price: '195000.00',
    tracking_code: null,
    created_at: '2026-12-15T14:00:00Z',
    paid_at: null,
    items: [
      {
        id: 1,
        name: 'شامپو بدن',
        sku: 'PEY-BDW-001',
        quantity: 1,
        unit_retail_price: '195000.00',
        total_retail_price: '195000.00',
      },
    ],
  },
};

function maskPhone(phone) {
  const local = formatIranPhoneLocal(phone || '');
  if (local.length === 11 && local.startsWith('09')) {
    return `${local.slice(0, 4)} *** ${local.slice(7)}`;
  }
  return local || '—';
}

export function normalizePublicOrder(data, token = '', isPreview = false) {
  if (!data) return null;
  const rawItems = Array.isArray(data.items) ? data.items : [];

  return {
    token,
    isPreview,
    orderNumber: data.order_number || '',
    status: data.status || 'PENDING',
    recipientName: data.recipient_name || '',
    recipientPhoneMasked: maskPhone(data.recipient_phone),
    shippingAddress: data.shipping_address || '',
    shippingPostalCode: data.shipping_postal_code || '',
    totalRetailPrice: Number(data.total_retail_price ?? 0),
    trackingCode: data.tracking_code || '',
    createdAt: formatJalaliDateTime(data.created_at),
    paidAt: data.paid_at ? formatJalaliDateTime(data.paid_at) : null,
    items: rawItems.map((item, idx) => ({
      id: String(item.id ?? idx),
      name: item.name || item.product_snapshot?.name || `کالا #${idx + 1}`,
      sku: item.sku || item.product_snapshot?.sku || '',
      quantity: Number(item.quantity ?? 1),
      unitRetailPrice: Number(item.unit_retail_price ?? 0),
      totalRetailPrice: Number(item.total_retail_price ?? 0),
    })),
  };
}

function getPreviewOrder(token) {
  const clean = String(token || '').trim().toLowerCase();
  if (PREVIEW_ORDERS[clean]) {
    return PREVIEW_ORDERS[clean];
  }
  return {
    ...PREVIEW_ORDERS['demo-order'],
    order_number: `ORD-PREVIEW-${clean.slice(0, 8).toUpperCase() || '0001'}`,
  };
}

export const publicOrderPaymentService = {
  /**
   * Fetch public customer-safe order details by `public_payment_token`.
   * Preview fallback is used strictly for `demo-*` tokens.
   */
  async getPublicOrder(token) {
    const cleanToken = String(token || '').trim();
    if (!cleanToken) {
      return {
        ok: false,
        status: 400,
        message: 'شناسه لینک پرداخت نامعتبر است.',
      };
    }

    if (cleanToken.toLowerCase().startsWith('demo-')) {
      return {
        ok: true,
        isPreview: true,
        order: normalizePublicOrder(getPreviewOrder(cleanToken), cleanToken, true),
      };
    }

    try {
      const response = await apiClient.get(`/orders/public/${encodeURIComponent(cleanToken)}/`, {
        skipAuth: true,
        skipAuthRefresh: true,
      });
      return {
        ok: true,
        isPreview: false,
        order: normalizePublicOrder(response.data, cleanToken, false),
      };
    } catch (error) {
      const status = error?.response?.status;
      if (status === 404) {
        return {
          ok: false,
          status: 404,
          message: 'لینک پرداخت یافت نشد یا نامعتبر است.',
        };
      }

      const parsed = parseApiError(error, {}, 'امکان دریافت اطلاعات سفارش وجود ندارد.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  /**
   * Initiate Zibal test gateway payment for a public order.
   * When backend endpoint isn't available yet, returns a simulated local callback URL
   * so the full customer UX can be tested end-to-end in the browser.
   */
  async initiatePublicOrderPayment(token, order) {
    const cleanToken = String(token || '').trim();

    if (order?.isPreview || cleanToken.toLowerCase().startsWith('demo-')) {
      const mockTrackId = `DEMO-${Math.floor(10000000 + Math.random() * 89999999)}`;
      const params = new URLSearchParams({
        verified: '1',
        success: '1',
        preview: '1',
        trackId: mockTrackId,
        status: '2',
        orderNumber: order?.orderNumber || 'ORD-DEMO-1405-0842',
        amount: String(order?.totalRetailPrice ?? 0),
        message: 'پرداخت آزمایشی (پیش‌نمایش فرانت‌اند) با موفقیت شبیه‌سازی شد.',
      });
      return {
        ok: true,
        isPreview: true,
        trackId: mockTrackId,
        paymentUrl: `/pay/${encodeURIComponent(cleanToken)}/callback?${params.toString()}`,
      };
    }

    try {
      const response = await apiClient.post(
        `/orders/public/${encodeURIComponent(cleanToken)}/pay/`,
        {},
        { skipAuth: true, skipAuthRefresh: true }
      );
      const data = response.data || {};
      if (!data.payment_url) {
        return {
          ok: false,
          status: response.status || 502,
          message: 'آدرس انتقال به درگاه پرداخت از سرور دریافت نشد.',
        };
      }
      return {
        ok: true,
        isPreview: false,
        trackId: String(data.track_id ?? ''),
        paymentUrl: data.payment_url,
      };
    } catch (error) {
      const parsed = parseApiError(
        error,
        {},
        'امکان اتصال به درگاه پرداخت آزمایشی زیبال وجود ندارد.'
      );
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async verifyPublicOrderCallback(queryParams) {
    try {
      const response = await apiClient.get('/orders/payments/zibal/callback/', {
        params: { ...queryParams, format: 'json' },
        skipAuth: true,
        skipAuthRefresh: true,
      });
      const data = response.data || {};
      return {
        ok: Boolean(data.success),
        success: Boolean(data.success),
        message:
          data.message ||
          (data.success
            ? 'پرداخت سفارش با موفقیت تأیید شد.'
            : 'پرداخت ناموفق بود یا لغو شده است.'),
      };
    } catch (error) {
      const parsed = parseApiError(
        error,
        {},
        'تأیید نهایی پرداخت با درگاه زیبال انجام نشد.'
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
