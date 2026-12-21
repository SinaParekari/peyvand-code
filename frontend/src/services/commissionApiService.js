/**
 * Commission API service connected to Django REST Framework (`Commission` app).
 *
 * Endpoints:
 * - GET /api/commissions/cycles/?status=&page=
 * - GET /api/commissions/?cycle=&commission_type=&status=&date_from=&date_to=&page=
 * - GET /api/commissions/<int:pk>/
 * - GET /api/commissions/summary/?cycle=
 * - GET /api/commissions/snapshots/?cycle=&page=
 * - GET /api/commissions/snapshots/<int:pk>/
 * - GET /api/commissions/volume/summary/?cycle=&max_depth=
 * - GET /api/commissions/volume/eligible-orders/?cycle=&statuses=
 * - GET /api/commissions/volume/orders/<int:order_id>/
 */
import { apiClient, parseApiError } from './apiClient.js';
import { formatJalaliDate, formatJalaliDateTime } from '../utils/formatters.js';

export const COMMISSION_TYPE_LABELS = {
  UNILEVEL: 'پورسانت تک‌سطحی (Unilevel)',
  MATCHING_BONUS: 'پاداش همتراز (Matching Bonus)',
  RANK_BONUS: 'پاداش رتبه (Rank Bonus)',
};

export const COMMISSION_STATUS_LABELS = {
  PENDING: 'در انتظار تأیید',
  APPROVED: 'تأییدشده (در انتظار واریز)',
  PAID: 'واریزشده به کیف پول',
  CANCELLED: 'لغوشده',
};

export const CYCLE_STATUS_LABELS = {
  PENDING: 'در انتظار',
  PROCESSING: 'در حال پردازش',
  COMPLETED: 'نهایی‌شده',
  FAILED: 'ناموفق',
};

function formatRankSnapshotLabel(rankSnapshot) {
  if (!rankSnapshot) return '—';
  if (typeof rankSnapshot === 'string') return rankSnapshot || '—';
  if (typeof rankSnapshot === 'object') {
    return rankSnapshot.name || (rankSnapshot.tier_order ? `رتبه ${rankSnapshot.tier_order}` : '—');
  }
  return '—';
}

function buildSourceSummary(item) {
  if (item.commission_type === 'UNILEVEL') {
    const parts = [];
    if (item.source_order_number) parts.push(`سفارش ${item.source_order_number}`);
    if (item.source_member_name) parts.push(`از ${item.source_member_name}`);
    if (item.level) parts.push(`سطح ${item.level}`);
    return parts.join(' · ') || 'فروش زیرمجموعه';
  }
  if (item.commission_type === 'MATCHING_BONUS') {
    return 'محاسبه‌شده از پورسانت تک‌سطحی اعضای مستقیم';
  }
  if (item.commission_type === 'RANK_BONUS') {
    const rankName = formatRankSnapshotLabel(item.rank_snapshot);
    return rankName !== '—' ? `پاداش کسب رتبه ${rankName}` : 'پاداش ارتقای رتبه';
  }
  return '—';
}

export function normalizeCycle(item) {
  if (!item) return null;
  const statusLabel = CYCLE_STATUS_LABELS[item.status] || item.status;
  return {
    id: String(item.id),
    period: item.period || '',
    label: `${item.period} (${statusLabel})`,
    status: item.status || 'PENDING',
    statusLabel,
    startedAt: item.started_at ? formatJalaliDateTime(item.started_at) : null,
    completedAt: item.completed_at ? formatJalaliDateTime(item.completed_at) : null,
  };
}

export function normalizeCommissionEntry(item) {
  if (!item) return null;
  const type = item.commission_type || '';
  const status = item.status || 'PENDING';
  const rateNumber = item.rate !== null && item.rate !== undefined ? Number(item.rate) : null;
  const calcBaseNumber =
    item.calculation_base !== null && item.calculation_base !== undefined
      ? Number(item.calculation_base)
      : null;

  return {
    id: String(item.id),
    cycleId: String(item.cycle),
    cyclePeriod: item.cycle_period || '',
    cycleStatus: item.cycle_status || '',
    cycleLabel: item.cycle_period || `#${item.cycle}`,
    type,
    typeLabel: COMMISSION_TYPE_LABELS[type] || type,
    amount: Number(item.amount ?? 0),
    calculationBase: calcBaseNumber,
    rate: rateNumber,
    level: item.level ?? null,
    sourceMemberId: item.source_member ? String(item.source_member) : null,
    sourceMemberName: item.source_member_name || '',
    sourceOrderId: item.source_order ? String(item.source_order) : null,
    sourceOrderNumber: item.source_order_number || '',
    sourceSummary: buildSourceSummary(item),
    rankSnapshotRaw: item.rank_snapshot || {},
    rankSnapshot: formatRankSnapshotLabel(item.rank_snapshot),
    calculationDetailsRaw: item.calculation_details || null,
    status,
    statusLabel: COMMISSION_STATUS_LABELS[status] || status,
    walletTxId: item.wallet_transaction_id ? `#${item.wallet_transaction_id}` : null,
    calculationDate: formatJalaliDate(item.created_at),
    createdAt: formatJalaliDateTime(item.created_at),
    createdAtRaw: item.created_at || '',
  };
}

export function normalizeCommissionSummary(data) {
  if (!data) {
    return {
      cycleId: null,
      period: null,
      totalAmount: 0,
      totalEntries: 0,
      payableTotal: 0,
      unilevel: 0,
      matching: 0,
      rankBonus: 0,
      byType: {},
      byStatus: {},
    };
  }

  const byType = data.by_type || {};
  const byStatus = data.by_status || {};

  return {
    cycleId: data.cycle_id ? String(data.cycle_id) : null,
    period: data.period || null,
    totalAmount: Number(data.total_amount ?? 0),
    totalEntries: Number(data.total_entries ?? 0),
    payableTotal: Number(data.payable_total ?? 0),
    unilevel: Number(byType.UNILEVEL ?? 0),
    matching: Number(byType.MATCHING_BONUS ?? 0),
    rankBonus: Number(byType.RANK_BONUS ?? 0),
    byType,
    byStatus,
  };
}

export function normalizeSnapshot(item) {
  if (!item) return null;
  return {
    id: String(item.id),
    cycleId: String(item.cycle),
    cyclePeriod: item.cycle_period || '',
    cycleStatus: item.cycle_status || '',
    cycleLabel: item.cycle_period || `#${item.cycle}`,
    sponsorReferralCode: item.sponsor_referral_code || '',
    personalBv: Number(item.personal_bv ?? 0),
    groupBv: Number(item.group_bv ?? 0),
    qualifiedFrontlineCount: Number(item.qualified_frontline_count ?? 0),
    rankSnapshotRaw: item.rank_snapshot || {},
    rankAchieved: formatRankSnapshotLabel(item.rank_snapshot),
    qualified: Boolean(item.qualified),
    unqualifiedReason: item.unqualified_reason || '',
    snapshotDate: formatJalaliDate(item.created_at),
    createdAt: formatJalaliDateTime(item.created_at),
  };
}

function normalizeRankTier(tier) {
  if (!tier) return null;
  return {
    id: String(tier.id),
    name: tier.name || '',
    tierOrder: Number(tier.tier_order ?? 0),
    requiredPbv: Number(tier.required_pbv ?? 0),
    requiredGroupBv: Number(tier.required_group_bv ?? 0),
    requiredQualifiedFrontline: Number(tier.required_qualified_frontline ?? 0),
  };
}

export function normalizeVolumeSummary(data) {
  if (!data) {
    return {
      cycleId: null,
      period: null,
      cycleStatus: null,
      maxDepth: 10,
      personalBv: 0,
      teamBv: 0,
      groupBvDepth3: 0,
      totalBv: 0,
      eligibleOrdersCount: 0,
      activeDirectCount: 0,
      minMonthlyPbv: null,
      currentRank: null,
      nextRank: null,
    };
  }

  return {
    cycleId: data.cycle_id ? String(data.cycle_id) : null,
    period: data.period || null,
    cycleStatus: data.cycle_status || null,
    maxDepth: Number(data.max_depth ?? 10),
    personalBv: Number(data.personal_bv ?? 0),
    teamBv: Number(data.team_bv ?? 0),
    groupBvDepth3: Number(data.group_bv_depth_3 ?? 0),
    totalBv: Number(data.total_bv ?? 0),
    eligibleOrdersCount: Number(data.eligible_orders_count ?? 0),
    activeDirectCount: Number(data.active_direct_count ?? 0),
    minMonthlyPbv:
      data.min_monthly_pbv !== null && data.min_monthly_pbv !== undefined
        ? Number(data.min_monthly_pbv)
        : null,
    currentRank: normalizeRankTier(data.current_rank),
    nextRank: normalizeRankTier(data.next_rank),
  };
}

export function normalizeEligibleOrderVolume(item) {
  if (!item) return null;
  return {
    id: String(item.id),
    orderNumber: item.order_number || '',
    status: item.status || '',
    cycleId: item.commission_cycle ? String(item.commission_cycle) : null,
    cyclePeriod: item.cycle_period || '',
    calculatedBv: Number(item.calculated_bv ?? 0),
    storedTotalBv: Number(item.stored_total_bv ?? 0),
    createdAt: formatJalaliDateTime(item.created_at),
    shippedAt: item.shipped_at ? formatJalaliDateTime(item.shipped_at) : null,
    deliveredAt: item.delivered_at ? formatJalaliDateTime(item.delivered_at) : null,
  };
}

export const commissionApiService = {
  async listCycles({ status = '', page = 1 } = {}) {
    try {
      const params = { page };
      if (status) params.status = status;
      const response = await apiClient.get('/commissions/cycles/', { params });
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
        results: results.map(normalizeCycle),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت چرخه‌های ماهانه پورسانت.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async listAllCycles(maxPages = 10) {
    const all = [];
    let page = 1;
    while (page <= maxPages) {
      const res = await commissionApiService.listCycles({ page });
      if (!res.ok) return res;
      all.push(...res.results);
      if (!res.next) {
        return { ok: true, count: res.count, results: all };
      }
      page += 1;
    }
    return { ok: true, count: all.length, results: all };
  },

  async listCommissions({
    cycle = '',
    commissionType = '',
    status = '',
    dateFrom = '',
    dateTo = '',
    page = 1,
  } = {}) {
    try {
      const params = { page };
      if (cycle && cycle !== 'ALL') params.cycle = cycle;
      if (commissionType && commissionType !== 'ALL') params.commission_type = commissionType;
      if (status && status !== 'ALL') params.status = status;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;

      const response = await apiClient.get('/commissions/', { params });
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
        results: results.map(normalizeCommissionEntry),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت فهرست پورسانت‌ها.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async getCommissionDetail(commissionId) {
    try {
      const response = await apiClient.get(`/commissions/${commissionId}/`);
      return {
        ok: true,
        commission: normalizeCommissionEntry(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت جزئیات پورسانت.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async getSummary({ cycle = '' } = {}) {
    try {
      const params = {};
      if (cycle && cycle !== 'ALL') params.cycle = cycle;
      const response = await apiClient.get('/commissions/summary/', { params });
      return {
        ok: true,
        summary: normalizeCommissionSummary(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت خلاصه پورسانت‌ها.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async listSnapshots({ cycle = '', page = 1 } = {}) {
    try {
      const params = { page };
      if (cycle && cycle !== 'ALL') params.cycle = cycle;
      const response = await apiClient.get('/commissions/snapshots/', { params });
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
        results: results.map(normalizeSnapshot),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت اسنپ‌شات‌های ماهانه.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async getVolumeSummary({ cycle = '', maxDepth } = {}) {
    try {
      const params = {};
      if (cycle && cycle !== 'ALL') params.cycle = cycle;
      if (maxDepth !== undefined && maxDepth !== null && maxDepth !== '') {
        params.max_depth = maxDepth;
      }
      const response = await apiClient.get('/commissions/volume/summary/', { params });
      return {
        ok: true,
        volume: normalizeVolumeSummary(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت آمار حجم فروش (BV).');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async listEligibleOrdersVolume({ cycle = '', statuses = '' } = {}) {
    try {
      const params = {};
      if (cycle && cycle !== 'ALL') params.cycle = cycle;
      if (statuses) params.statuses = Array.isArray(statuses) ? statuses.join(',') : statuses;
      const response = await apiClient.get('/commissions/volume/eligible-orders/', { params });
      const list = Array.isArray(response.data) ? response.data : [];
      return {
        ok: true,
        results: list.map(normalizeEligibleOrderVolume).filter(Boolean),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت سفارش‌های مشمول حجم فروش.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async getOrderVolume(orderId) {
    try {
      const response = await apiClient.get(`/commissions/volume/orders/${orderId}/`);
      return {
        ok: true,
        orderVolume: normalizeEligibleOrderVolume(response.data),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در محاسبه حجم BV سفارش.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },

  async getPerformanceSeries({ months = 6 } = {}) {
    try {
      const response = await apiClient.get('/commissions/performance/', {
        params: { months },
      });
      const list = Array.isArray(response.data) ? response.data : [];
      return {
        ok: true,
        series: list.map((item) => ({
          cycleId: String(item.cycle_id ?? ''),
          cycle: item.period || '',
          pbv: Number(item.pbv ?? 0),
          commission: Number(item.commission ?? 0),
          retailProfit: Number(item.retail_profit ?? 0),
        })),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت روند عملکرد ماهانه.');
      return { ok: false, status: parsed.status, message: parsed.message };
    }
  },
};
