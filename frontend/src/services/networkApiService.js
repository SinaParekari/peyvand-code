/**
 * Network API service connected to Django REST Framework (`Member` app `NetworkEngine`).
 *
 * Privacy-safe organizational endpoints (no phone, email, address, IBAN, wallet, or volume):
 * - GET /api/network/summary/?max_depth=
 * - GET /api/network/tree/?max_depth=
 * - GET /api/network/direct/?active_only=
 * - GET /api/network/downline/?max_depth=&active_only=&level=
 * - GET /api/network/uplines/?max_depth=&include_inactive=&level=
 */
import { apiClient, parseApiError } from './apiClient.js';
import { formatJalaliDate } from '../utils/formatters.js';

export function normalizeNetworkMember(node) {
  if (!node) return null;

  const isActive = Boolean(node.is_active);
  const membershipStatus = node.membership_status || (isActive ? 'ACTIVE' : 'INACTIVE');
  const displayStatus = isActive
    ? 'ACTIVE'
    : membershipStatus === 'SUSPENDED'
      ? 'SUSPENDED'
      : 'INACTIVE';

  const children = Array.isArray(node.children)
    ? node.children.map(normalizeNetworkMember).filter(Boolean)
    : [];

  return {
    id: String(node.id),
    memberCode: node.referral_code || '',
    referralCode: node.referral_code || '',
    fullName: (node.full_name || '').trim() || 'عضو پیوند',
    rank: node.rank || 'بدون رتبه',
    approvalStatus: node.approval_status || '',
    membershipStatus,
    status: displayStatus,
    isActive,
    level: Number(node.level ?? 0),
    treeDepth: Number(node.tree_depth ?? 0),
    sponsorId: node.sponsor_id !== null && node.sponsor_id !== undefined ? String(node.sponsor_id) : null,
    sponsorName: node.sponsor_name || '—',
    joinDate: node.joined_at ? formatJalaliDate(node.joined_at) : '—',
    joinedAtRaw: node.joined_at || '',
    directCount: Number(node.direct_count ?? children.length),
    children,
  };
}

export function normalizeNetworkSummary(data) {
  if (!data) {
    return {
      referralCode: '',
      treeDepth: 0,
      sponsor: null,
      directCount: 0,
      activeDirectCount: 0,
      totalMembers: 0,
      activeMembers: 0,
      maxDepth: 0,
      byLevel: {},
    };
  }

  return {
    referralCode: data.referral_code || '',
    treeDepth: Number(data.tree_depth ?? 0),
    sponsor: data.sponsor ? normalizeNetworkMember(data.sponsor) : null,
    directCount: Number(data.direct_count ?? 0),
    activeDirectCount: Number(data.active_direct_count ?? 0),
    totalMembers: Number(data.total_members ?? 0),
    activeMembers: Number(data.active_members ?? 0),
    maxDepth: Number(data.network_depth ?? 0),
    byLevel: data.by_level || {},
  };
}

export const networkApiService = {
  async getSummary({ maxDepth } = {}) {
    try {
      const params = {};
      if (maxDepth !== undefined && maxDepth !== null && maxDepth !== '') {
        params.max_depth = maxDepth;
      }
      const response = await apiClient.get('/network/summary/', { params });
      return {
        ok: true,
        summary: normalizeNetworkSummary(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت خلاصه آمار شبکه.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async getTree({ maxDepth } = {}) {
    try {
      const params = {};
      if (maxDepth !== undefined && maxDepth !== null && maxDepth !== '') {
        params.max_depth = maxDepth;
      }
      const response = await apiClient.get('/network/tree/', { params });
      const data = response.data || {};
      return {
        ok: true,
        summary: normalizeNetworkSummary(data.summary),
        tree: normalizeNetworkMember(data.tree),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت ساختار درختی شبکه.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async getDirectMembers({ activeOnly = false } = {}) {
    try {
      const params = {};
      if (activeOnly) params.active_only = 'true';
      const response = await apiClient.get('/network/direct/', { params });
      const list = Array.isArray(response.data) ? response.data : [];
      return {
        ok: true,
        results: list.map(normalizeNetworkMember).filter(Boolean),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت معرفی‌های مستقیم.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async getDownline({ maxDepth, activeOnly = false, level } = {}) {
    try {
      const params = {};
      if (maxDepth !== undefined && maxDepth !== null && maxDepth !== '') {
        params.max_depth = maxDepth;
      }
      if (activeOnly) params.active_only = 'true';
      if (level !== undefined && level !== null && level !== '') {
        params.level = level;
      }
      const response = await apiClient.get('/network/downline/', { params });
      const list = Array.isArray(response.data) ? response.data : [];
      return {
        ok: true,
        results: list
          .map((entry) => ({
            level: Number(entry.level ?? 0),
            member: normalizeNetworkMember(entry.member),
          }))
          .filter((entry) => entry.member),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت فهرست اعضای زیرمجموعه.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async getUplines({ maxDepth, includeInactive = true, level } = {}) {
    try {
      const params = {};
      if (maxDepth !== undefined && maxDepth !== null && maxDepth !== '') {
        params.max_depth = maxDepth;
      }
      if (!includeInactive) params.include_inactive = 'false';
      if (level !== undefined && level !== null && level !== '') {
        params.level = level;
      }
      const response = await apiClient.get('/network/uplines/', { params });
      const list = Array.isArray(response.data) ? response.data : [];
      return {
        ok: true,
        results: list
          .map((entry) => ({
            level: Number(entry.level ?? 0),
            isActive: Boolean(entry.is_active),
            member: normalizeNetworkMember(entry.member),
          }))
          .filter((entry) => entry.member),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت زنجیره حامیان (Upline).');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },
};
