/**
 * Order API service connected to Django REST Framework.
 *
 * Endpoints:
 * - GET  /api/orders/?page=<n>     (OrderListAPIView — PageNumberPagination)
 * - POST /api/orders/              (OrderListAPIView.post — create order)
 * - GET  /api/orders/<int:pk>/     (OrderDetailAPIView — order detail + items)
 * - POST /api/orders/<int:pk>/cancel/ (OrderCancelAPIView — cancel with required reason)
 */
import { apiClient, parseApiError } from './apiClient.js';
import { formatIranPhoneLocal } from '../utils/authValidators.js';
import { formatJalaliDate, formatJalaliDateTime } from '../utils/formatters.js';

const ORDER_FIELD_MAP = {
  customer: 'customer',
  payment_method: 'paymentMethod',
  items: 'items',
  reason: 'reason',
};

function derivePaymentStatus(status, paidAt, paymentMethod) {
  if (status === 'CANCELLED') return 'CANCELLED';
  if (status === 'FAILED') return 'FAILED';
  if (paidAt || ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'].includes(status)) {
    return 'COMPLETED';
  }
  return paymentMethod === 'WALLET' ? 'PENDING_WALLET_DEBIT' : 'AWAITING_PAYMENT';
}

function deriveProfitSettlementStatus(profitSettlementMethod, status) {
  if (profitSettlementMethod === 'EXTERNAL') return 'SETTLED_EXTERNALLY';
  if (status === 'DELIVERED') return 'CREDITED_TO_WALLET';
  if (status === 'CANCELLED' || status === 'FAILED') return 'NOT_APPLICABLE';
  return 'PENDING_DELIVERY';
}

function buildOrderTimeline(item) {
  const status = item.status || 'PENDING';
  const createdDate = formatJalaliDateTime(item.created_at);
  const paidDate = item.paid_at ? formatJalaliDateTime(item.paid_at) : null;
  const shippedDate = item.shipped_at ? formatJalaliDateTime(item.shipped_at) : null;
  const deliveredDate = item.delivered_at ? formatJalaliDateTime(item.delivered_at) : null;
  const cancelledDate = item.cancelled_at ? formatJalaliDateTime(item.cancelled_at) : null;

  const isPaid = Boolean(paidDate) || ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'].includes(status);
  const isProcessing = ['PROCESSING', 'SHIPPED', 'DELIVERED'].includes(status);
  const isShipped = Boolean(shippedDate) || ['SHIPPED', 'DELIVERED'].includes(status);
  const isDelivered = Boolean(deliveredDate) || status === 'DELIVERED';

  const timeline = [
    {
      key: 'CREATED',
      label: 'ثبت سفارش در سامانه',
      date: createdDate,
      completed: true,
    },
  ];

  if (status === 'CANCELLED') {
    if (isPaid) {
      timeline.push({
        key: 'PAID',
        label: 'پرداخت تأیید شده',
        date: paidDate,
        completed: true,
      });
    }
    timeline.push({
      key: 'CANCELLED',
      label: 'سفارش لغو شد',
      date: cancelledDate || formatJalaliDateTime(item.updated_at),
      completed: true,
      isDanger: true,
    });
    return timeline;
  }

  if (status === 'FAILED') {
    timeline.push({
      key: 'FAILED',
      label: 'سفارش / پرداخت ناموفق',
      date: formatJalaliDateTime(item.updated_at),
      completed: true,
      isDanger: true,
    });
    return timeline;
  }

  timeline.push(
    {
      key: 'PAID',
      label:
        item.payment_method === 'WALLET'
          ? 'تأیید پرداخت از کیف پول عضو'
          : 'تأیید پرداخت مشتری',
      date: paidDate,
      completed: isPaid,
    },
    {
      key: 'PROCESSING',
      label: 'آماده‌سازی در انبار شرکت',
      date: null,
      completed: isProcessing,
    },
    {
      key: 'SHIPPED',
      label: item.tracking_code
        ? `ارسال مرسوله (کد رهگیری: ${item.tracking_code})`
        : 'ارسال مرسوله',
      date: shippedDate,
      completed: isShipped,
    },
    {
      key: 'DELIVERED',
      label: 'تحویل موفق به مشتری',
      date: deliveredDate,
      completed: isDelivered,
    }
  );

  return timeline;
}

export function normalizeOrderItem(item) {
  if (!item) return null;
  const snapshot = item.product_snapshot || {};
  return {
    id: String(item.id),
    productId: String(item.product),
    name: snapshot.name || `محصول #${item.product}`,
    sku: snapshot.sku || '',
    description: snapshot.description || '',
    quantity: Number(item.quantity ?? 1),
    memberPrice: Number(item.unit_member_price ?? 0),
    retailPrice: Number(item.unit_retail_price ?? 0),
    unitProfit: Number(item.unit_profit ?? 0),
    bv: Number(item.unit_bv ?? 0),
    totalMemberPrice: Number(item.total_member_price ?? 0),
    totalRetailPrice: Number(item.total_retail_price ?? 0),
    totalProfit: Number(item.total_profit ?? 0),
    totalBv: Number(item.total_bv ?? 0),
  };
}

export function normalizeOrderListItem(item) {
  if (!item) return null;
  const status = item.status || 'PENDING';
  const paymentMethod = item.payment_method || '';
  const profitSettlementMethod =
    item.profit_settlement_method ||
    (paymentMethod === 'WALLET' ? 'EXTERNAL' : 'WALLET');

  return {
    id: String(item.id),
    orderNumber: item.order_number || String(item.id),
    customerId: String(item.customer),
    customerName: item.recipient_name || '',
    status,
    paymentMethod,
    paymentStatus: derivePaymentStatus(status, item.paid_at, paymentMethod),
    profitSettlementMethod,
    profitSettlementStatus: deriveProfitSettlementStatus(profitSettlementMethod, status),
    totalMemberPrice: Number(item.total_member_price ?? 0),
    totalRetailPrice: Number(item.total_retail_price ?? 0),
    retailProfit: Number(item.total_profit ?? 0),
    totalBv: Number(item.total_bv ?? 0),
    createdAt: formatJalaliDate(item.created_at),
    createdAtRaw: item.created_at || '',
  };
}

export function normalizeOrderDetail(item) {
  if (!item) return null;
  const base = normalizeOrderListItem(item);
  const publicToken = item.public_payment_token || '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const paymentLink =
    item.payment_link ||
    (publicToken && origin ? `${origin}/pay/${publicToken}` : '');

  return {
    ...base,
    publicPaymentToken: publicToken,
    paymentLink,
    trackingCode: item.tracking_code || '',
    customerPhone: formatIranPhoneLocal(item.recipient_phone || ''),
    customerAddress: item.shipping_address || '',
    shippingPostalCode: item.shipping_postal_code || '',
    paidAt: item.paid_at ? formatJalaliDateTime(item.paid_at) : null,
    shippedAt: item.shipped_at ? formatJalaliDateTime(item.shipped_at) : null,
    deliveredAt: item.delivered_at ? formatJalaliDateTime(item.delivered_at) : null,
    cancelledAt: item.cancelled_at ? formatJalaliDateTime(item.cancelled_at) : null,
    updatedAt: item.updated_at ? formatJalaliDateTime(item.updated_at) : null,
    items: Array.isArray(item.items) ? item.items.map(normalizeOrderItem) : [],
    timeline: buildOrderTimeline(item),
  };
}

export const orderApiService = {
  async listOrders({ page = 1 } = {}) {
    try {
      const response = await apiClient.get('/orders/', {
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
        results: results.map(normalizeOrderListItem),
      };
    } catch (error) {
      const parsed = parseApiError(error, ORDER_FIELD_MAP, 'خطا در دریافت فهرست سفارش‌ها.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async listAllOrders(maxPages = 20) {
    const allOrders = [];
    let page = 1;

    while (page <= maxPages) {
      const res = await orderApiService.listOrders({ page });
      if (!res.ok) return res;

      allOrders.push(...res.results);

      if (!res.next) {
        return {
          ok: true,
          count: res.count,
          results: allOrders,
        };
      }

      page += 1;
    }

    return {
      ok: true,
      count: allOrders.length,
      results: allOrders,
    };
  },

  async getSummary() {
    try {
      const response = await apiClient.get('/orders/summary/');
      const data = response.data || {};
      return {
        ok: true,
        summary: {
          total: Number(data.total ?? 0),
          pending: Number(data.pending ?? 0),
          paid: Number(data.paid ?? 0),
          processing: Number(data.processing ?? 0),
          shipped: Number(data.shipped ?? 0),
          delivered: Number(data.delivered ?? 0),
          cancelled: Number(data.cancelled ?? 0),
          failed: Number(data.failed ?? 0),
        },
      };
    } catch (error) {
      const parsed = parseApiError(error, ORDER_FIELD_MAP, 'خطا در دریافت خلاصه آمار سفارش‌ها.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async getOrderDetail(orderId) {
    try {
      const response = await apiClient.get(`/orders/${orderId}/`);
      return {
        ok: true,
        order: normalizeOrderDetail(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(error, ORDER_FIELD_MAP, 'خطا در دریافت جزئیات سفارش.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async createOrder({ customerId, paymentMethod, items }) {
    try {
      const payload = {
        customer: Number(customerId),
        payment_method: paymentMethod,
        items: items.map((item) => ({
          product: Number(item.id || item.productId),
          quantity: Number(item.quantity),
        })),
      };

      const response = await apiClient.post('/orders/', payload);
      return {
        ok: true,
        order: normalizeOrderDetail(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(
        error,
        ORDER_FIELD_MAP,
        'خطا در ثبت سفارش جدید. لطفاً اطلاعات را بررسی کنید.'
      );
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
        fieldErrors: parsed.fieldErrors,
      };
    }
  },

  async cancelOrder(orderId, reason) {
    try {
      const response = await apiClient.post(`/orders/${orderId}/cancel/`, {
        reason: String(reason || '').trim(),
      });
      return {
        ok: true,
        order: normalizeOrderDetail(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(
        error,
        ORDER_FIELD_MAP,
        'خطا در لغو سفارش. لطفاً مجدداً تلاش کنید.'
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
