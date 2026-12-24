/**
 * Notifications API service connected to Django REST Framework (`Notification` app).
 *
 * Connected DRF endpoints:
 * - GET  /api/notifications/?unread_only=&category=&page=
 * - GET  /api/notifications/unread-count/
 * - POST /api/notifications/<id>/read/
 * - POST /api/notifications/mark-all-read/
 */
import { apiClient, parseApiError } from './apiClient.js';
import { formatJalaliDateTime } from '../utils/formatters.js';

export function normalizeNotification(item) {
  if (!item) return null;
  return {
    id: String(item.id),
    category: item.category || 'SYSTEM',
    level: item.level || 'INFO',
    title: item.title || '',
    description: item.message || '',
    route: item.action_url || '',
    metadata: item.metadata || {},
    read: Boolean(item.is_read),
    readAt: item.read_at || null,
    createdAtRaw: item.created_at || '',
    date: item.created_at ? formatJalaliDateTime(item.created_at) : '',
  };
}

export const notificationApiService = {
  async listNotifications({ unreadOnly = false, category = '', page = 1 } = {}) {
    try {
      const params = { page };
      if (unreadOnly) params.unread_only = 'true';
      if (category) params.category = category;
      const response = await apiClient.get('/notifications/', { params });
      const data = response.data || {};
      const list = Array.isArray(data.results) ? data.results : Array.isArray(data) ? data : [];
      const normalized = list.map(normalizeNotification).filter(Boolean);
      const unreadCount =
        typeof data.unread_count === 'number'
          ? data.unread_count
          : normalized.filter((n) => !n.read).length;

      return {
        ok: true,
        results: normalized,
        count: Number(data.count ?? normalized.length),
        unreadCount,
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت اعلان‌ها.');
      return { ok: false, status: parsed.status, message: parsed.message, results: [], unreadCount: 0 };
    }
  },

  async getUnreadCount() {
    try {
      const response = await apiClient.get('/notifications/unread-count/');
      return {
        ok: true,
        unreadCount: Number(response.data?.unread_count ?? 0),
      };
    } catch {
      return { ok: false, unreadCount: 0 };
    }
  },

  async markRead(notificationId) {
    try {
      const response = await apiClient.post(`/notifications/${notificationId}/read/`);
      return {
        ok: true,
        notification: normalizeNotification(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در علامت‌گذاری اعلان.');
      return { ok: false, message: parsed.message };
    }
  },

  async markAllRead() {
    try {
      const response = await apiClient.post('/notifications/mark-all-read/');
      return {
        ok: true,
        updatedCount: Number(response.data?.updated_count ?? 0),
        unreadCount: Number(response.data?.unread_count ?? 0),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در علامت‌گذاری اعلان‌ها.');
      return { ok: false, message: parsed.message };
    }
  },
};
