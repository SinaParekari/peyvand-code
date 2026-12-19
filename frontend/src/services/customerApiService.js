/**
 * CustomerContact API service connected to Django REST Framework.
 *
 * Endpoints:
 * - GET    /api/customers/?search=&limit=&offset=   (CustomerContactListView)
 * - POST   /api/customers/create/                   (CustomerContactCreateView)
 * - GET    /api/customers/<pk>/                     (CustomerDetailUpdateView)
 * - PATCH  /api/customers/<pk>/                     (CustomerDetailUpdateView)
 * - GET    /api/customers/<pk>/orders/?limit=&offset= (CustomerOrderListView)
 */
import { apiClient, parseApiError } from './apiClient.js';
import {
  formatIranPhoneLocal,
  normalizeDigits,
  normalizeIranPhoneToE164,
} from '../utils/authValidators.js';
import { formatJalaliDate } from '../utils/formatters.js';

const CUSTOMER_FIELD_MAP = {
  full_name: 'fullName',
  phone_number: 'phone',
  address: 'address',
  city: 'city',
  postal_code: 'postalCode',
  email: 'email',
  note: 'note',
};

function normalizeSearchQuery(rawSearch) {
  const trimmed = normalizeDigits(rawSearch).trim();
  if (!trimmed) return '';
  const compact = trimmed.replace(/[\s-]+/g, '');
  if (/^09\d+$/.test(compact)) {
    return `+98${compact.slice(1)}`;
  }
  return trimmed;
}

export function normalizeCustomerListItem(item) {
  if (!item) return null;
  return {
    id: String(item.id),
    fullName: item.full_name || '',
    phone: formatIranPhoneLocal(item.phone_number || ''),
    phoneNumber: item.phone_number || '',
    city: item.city || '',
    createdAt: formatJalaliDate(item.created_at),
    createdAtRaw: item.created_at || '',
    orderCount: Number(item.orders_count ?? 0),
  };
}

export function normalizeCustomerDetail(item) {
  if (!item) return null;
  return {
    id: String(item.id),
    fullName: item.full_name || '',
    phone: formatIranPhoneLocal(item.phone_number || ''),
    phoneNumber: item.phone_number || '',
    city: item.city || '',
    email: item.email || '',
    note: item.note || '',
    address: item.address || '',
    postalCode: item.postal_code || '',
    createdAt: formatJalaliDate(item.created_at),
    createdAtRaw: item.created_at || '',
    totalOrders: Number(item.total_orders ?? 0),
    totalPurchaseValue: Number(item.total_purchase_value ?? 0),
  };
}

export function normalizeCustomerOrder(item) {
  if (!item) return null;
  return {
    id: String(item.id),
    orderNumber: item.order_number || String(item.id),
    createdAt: formatJalaliDate(item.created_at),
    createdAtRaw: item.created_at || '',
    totalRetailPrice: Number(item.total_retail_price ?? 0),
    paymentMethod: item.payment_method || '',
    status: item.status || '',
  };
}

function buildCustomerPayload(values) {
  return {
    full_name: String(values.fullName || '').trim(),
    phone_number: normalizeIranPhoneToE164(values.phone || ''),
    address: String(values.address || '').trim(),
    city: String(values.city || '').trim() || null,
    postal_code: normalizeDigits(values.postalCode || '').replace(/\s+/g, ''),
    email: String(values.email || '').trim(),
    note: String(values.note || '').trim(),
  };
}

export const customerApiService = {
  async listCustomers({ search = '', limit = 10, offset = 0 } = {}) {
    try {
      const params = { limit, offset };
      const normalizedSearch = normalizeSearchQuery(search);
      if (normalizedSearch) {
        params.search = normalizedSearch;
      }

      const response = await apiClient.get('/customers/', { params });
      const data = response.data || {};
      const results = Array.isArray(data.results) ? data.results : Array.isArray(data) ? data : [];

      return {
        ok: true,
        count: typeof data.count === 'number' ? data.count : results.length,
        next: data.next || null,
        previous: data.previous || null,
        results: results.map(normalizeCustomerListItem),
      };
    } catch (error) {
      const parsed = parseApiError(error, CUSTOMER_FIELD_MAP, 'خطا در دریافت فهرست مشتریان.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async getCustomerDetail(customerId) {
    try {
      const response = await apiClient.get(`/customers/${customerId}/`);
      return {
        ok: true,
        customer: normalizeCustomerDetail(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(error, CUSTOMER_FIELD_MAP, 'خطا در دریافت اطلاعات مشتری.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async getCustomerOrders(customerId, { limit = 10, offset = 0 } = {}) {
    try {
      const response = await apiClient.get(`/customers/${customerId}/orders/`, {
        params: { limit, offset },
      });
      const data = response.data || {};
      const results = Array.isArray(data.results) ? data.results : Array.isArray(data) ? data : [];

      return {
        ok: true,
        count: typeof data.count === 'number' ? data.count : results.length,
        next: data.next || null,
        previous: data.previous || null,
        results: results.map(normalizeCustomerOrder),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت تاریخچه سفارش‌های مشتری.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async createCustomer(values) {
    try {
      const payload = buildCustomerPayload(values);
      const response = await apiClient.post('/customers/create/', payload);
      return {
        ok: true,
        customer: normalizeCustomerDetail(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(
        error,
        CUSTOMER_FIELD_MAP,
        'خطا در ثبت مشتری جدید. لطفاً اطلاعات را بررسی کنید.'
      );
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
        fieldErrors: parsed.fieldErrors,
      };
    }
  },

  async updateCustomer(customerId, values) {
    try {
      const payload = buildCustomerPayload(values);
      const response = await apiClient.patch(`/customers/${customerId}/`, payload);
      return {
        ok: true,
        customer: normalizeCustomerDetail(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(
        error,
        CUSTOMER_FIELD_MAP,
        'خطا در به‌روزرسانی اطلاعات مشتری. لطفاً اطلاعات را بررسی کنید.'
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
