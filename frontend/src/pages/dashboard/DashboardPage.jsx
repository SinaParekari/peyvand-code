import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Wallet,
  Percent,
  TrendingUp,
  Clock,
  Users,
  Network,
  Award,
  BarChart3,
  ShoppingBag,
  Plus,
  UserPlus,
  ArrowDownLeft,
  ArrowUpLeft,
  ChevronLeft,
} from 'lucide-react';
import StatCard from '../../components/common/StatCard.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { Tabs } from '../../components/common/Modal.jsx';
import { EmptyState } from '../../components/common/FeedbackStates.jsx';
import CustomerFormModal from '../../components/customers/CustomerFormModal.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { networkApiService } from '../../services/networkApiService.js';
import { walletApiService } from '../../services/walletApiService.js';
import { orderApiService } from '../../services/orderApiService.js';
import {
  COMMISSION_STATUS_LABELS,
  commissionApiService,
  normalizeVolumeSummary,
} from '../../services/commissionApiService.js';
import { formatNumber } from '../../utils/formatters.js';

function CompactPerformanceChart({ series }) {
  if (!Array.isArray(series) || series.length === 0) {
    return (
      <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 flex-1 flex flex-col justify-center">
        <EmptyState
          title="داده‌ای برای نمودار عملکرد ثبت نشده است"
          description="پس از ایجاد و پردازش دوره‌های ماهانه، روند پورسانت، سود خرده‌فروشی و PBV اینجا نمایش داده می‌شود."
        />
      </div>
    );
  }

  const maxValue = Math.max(
    ...series.map((s) => Math.max(s.commission, s.retailProfit)),
    1
  );
  const topScaleMillions = Math.max(1, Math.ceil(maxValue / 1000000));
  const scaleMax = topScaleMillions * 1000000;

  return (
    <div className="surface-card p-5 flex-1 flex flex-col justify-between">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-bold text-[#152238]">روند پورسانت و سود خرده‌فروشی ۶ دوره اخیر</h2>
          <p className="text-xs text-[#64748B] mt-0.5">بر حسب میلیون تومان در کنار حجم فروش شخصی (PBV)</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-[#475569] bg-[#F5F7FB] border border-[#E3E8F0] rounded-full px-3 py-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-b from-[#5580F5] to-[#2C55CC]" />
            پورسانت دوره
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-b from-[#2DD4BF] to-[#128978]" />
            سود خرده‌فروشی
          </span>
        </div>
      </div>

      <div className="relative">
        {/* Subtle horizontal scale reference lines */}
        <div
          aria-hidden="true"
          className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-0.5"
        >
          {[topScaleMillions, Math.round((topScaleMillions / 2) * 10) / 10, 0].map((tick) => (
            <div key={tick} className="flex items-center gap-2">
              <span className="text-[10px] font-numeric text-[#94A3B8] w-7 text-end shrink-0" dir="ltr">
                {tick}M
              </span>
              <span className="flex-1 border-t border-dashed border-[#E3E8F0]" />
            </div>
          ))}
        </div>

        <div className="grid gap-2 sm:gap-3 items-end h-48 pt-6 ps-9 border-b border-[#E3E8F0] relative z-10" style={{ gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }}>
          {series.map((item) => {
            const commH = Math.max(10, Math.round((item.commission / scaleMax) * 100));
            const retailH = Math.max(8, Math.round((item.retailProfit / scaleMax) * 100));
            const commM = (item.commission / 1000000).toFixed(1);
            return (
              <div key={item.cycle} className="group flex flex-col items-center h-full justify-end gap-1.5 px-1 rounded-t-xl hover:bg-[#3867E8]/[0.03] transition-colors">
                <span className="text-[10px] font-numeric font-semibold text-[#475569] group-hover:text-[#3867E8] transition-colors" dir="ltr">
                  {commM}M
                </span>
                <div className="w-full flex items-end justify-center gap-1.5 h-full">
                  <div
                    title={`پورسانت ${item.cycle}: ${formatNumber(item.commission)} تومان`}
                    style={{ height: `${commH}%` }}
                    className="w-3.5 sm:w-4.5 rounded-t-lg bg-gradient-to-b from-[#5B87FF] via-[#3867E8] to-[#264EC0] shadow-[0_-2px_10px_rgba(56,103,232,0.22)] group-hover:brightness-105 transition-all duration-300"
                  />
                  <div
                    title={`سود خرده‌فروشی ${item.cycle}: ${formatNumber(item.retailProfit)} تومان`}
                    style={{ height: `${retailH}%` }}
                    className="w-3.5 sm:w-4.5 rounded-t-lg bg-gradient-to-b from-[#34D3BF] via-[#19A995] to-[#128978] shadow-[0_-2px_10px_rgba(25,169,149,0.2)] group-hover:brightness-105 transition-all duration-300"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-2 sm:gap-3 ps-9 mt-2.5" style={{ gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }}>
        {series.map((item) => (
          <div key={item.cycle} className="text-center">
            <p className="text-xs font-semibold text-[#152238]">{item.cycle}</p>
            <p className="text-[11px] text-[#64748B] font-numeric mt-0.5">{item.pbv} BV</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { profile, orders, wallet, transactions, payoutRequests, addCustomer } = useMemberApp();
  const { showToast } = useToast();

  const [activityTab, setActivityTab] = useState('orders');
  const [customerModalOpen, setCustomerModalOpen] = useState(false);

  const [commissions, setCommissions] = useState([]);
  const [volumeSummary, setVolumeSummary] = useState(() => normalizeVolumeSummary(null));
  const [walletSummary, setWalletSummary] = useState(null);
  const [orderSummary, setOrderSummary] = useState(null);
  const [performanceSeries, setPerformanceSeries] = useState([]);
  const [networkSummary, setNetworkSummary] = useState({
    directCount: 0,
    totalMembers: 0,
    activeMembers: 0,
    maxDepth: 0,
  });
  const [downlineEntries, setDownlineEntries] = useState([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      commissionApiService.listCommissions({ page: 1 }),
      commissionApiService.getVolumeSummary(),
      commissionApiService.getPerformanceSeries({ months: 6 }),
      walletApiService.getSummary(),
      orderApiService.getSummary(),
      networkApiService.getSummary(),
      networkApiService.getDownline(),
    ]).then(([commRes, volRes, perfRes, walletRes, orderRes, sumRes, dlRes]) => {
      if (!active) return;
      if (commRes.ok) setCommissions(commRes.results);
      if (volRes.ok) setVolumeSummary(volRes.volume);
      if (perfRes.ok) setPerformanceSeries(perfRes.series);
      if (walletRes.ok) setWalletSummary(walletRes.summary);
      if (orderRes.ok) setOrderSummary(orderRes.summary);
      if (sumRes.ok) setNetworkSummary(sumRes.summary);
      if (dlRes.ok) setDownlineEntries(dlRes.results);
    });
    return () => {
      active = false;
    };
  }, []);

  const totalCommissionCredited = useMemo(() => {
    if (walletSummary) return walletSummary.totalCommissionCredited;
    return transactions
      .filter((tx) => tx.type === 'CREDIT' && tx.sourceType === 'COMMISSION')
      .reduce((sum, tx) => sum + tx.amount, 0);
  }, [walletSummary, transactions]);

  const totalRetailProfitCredited = useMemo(() => {
    if (walletSummary) return walletSummary.totalRetailProfitCredited;
    return transactions
      .filter((tx) => tx.type === 'CREDIT' && tx.sourceType === 'RETAIL_PROFIT')
      .reduce((sum, tx) => sum + tx.amount, 0);
  }, [walletSummary, transactions]);

  const pendingPayoutsSummary = useMemo(() => {
    if (walletSummary) {
      return {
        count: walletSummary.pendingPayoutsCount,
        total: walletSummary.pendingPayoutsTotal,
      };
    }
    const pending = payoutRequests.filter((p) => p.status === 'PENDING' || p.status === 'APPROVED');
    return {
      count: pending.length,
      total: pending.reduce((s, p) => s + p.amount, 0),
    };
  }, [walletSummary, payoutRequests]);

  const salesStats = useMemo(() => {
    if (orderSummary) return orderSummary;
    const total = orders.length;
    const pending = orders.filter((o) => o.status === 'PENDING').length;
    const delivered = orders.filter((o) => o.status === 'DELIVERED').length;
    const cancelled = orders.filter((o) => o.status === 'CANCELLED').length;
    return { total, pending, delivered, cancelled };
  }, [orderSummary, orders]);

  const recentRegistrations = useMemo(() => {
    return [...downlineEntries]
      .map((entry) => entry.member)
      .sort((a, b) => (a.joinedAtRaw < b.joinedAtRaw ? 1 : -1))
      .slice(0, 5);
  }, [downlineEntries]);

  const handleQuickAddCustomer = async (formValues) => {
    const result = await addCustomer(formValues);
    if (!result.ok) {
      return result;
    }
    setCustomerModalOpen(false);
    showToast({
      title: 'مشتری جدید ثبت شد',
      description: `${result.customer?.fullName || formValues.fullName} به فهرست مشتریان شما اضافه شد.`,
      type: 'success',
    });
    return { ok: true };
  };

  return (
    <div className="space-y-6">
      {/* Hero Welcome Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-[#152238] via-[#1B3156] to-[#122645] text-white p-6 sm:p-7 shadow-[0_14px_34px_-12px_rgba(21,34,56,0.38)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -start-12 w-64 h-64 rounded-full bg-[#3867E8]/28 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 end-10 w-64 h-64 rounded-full bg-[#19A995]/22 blur-3xl"
        />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-xs text-[11px] font-medium text-[#D6E2F5]">
              <span className="w-2 h-2 rounded-full bg-[#19A995]" />
              <span>
                {volumeSummary.period
                  ? `دوره فعال: ${volumeSummary.period}`
                  : 'پنل هوشمند مدیریت عضو'}
              </span>
              {volumeSummary.currentRank?.name && (
                <>
                  <span className="text-white/40">•</span>
                  <span className="text-[#5CEAD5] font-semibold">
                    رتبه {volumeSummary.currentRank.name}
                  </span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-white">
              سلام، {profile.fullName}
            </h1>
            <p className="text-sm text-[#C1D0E6] max-w-2xl leading-relaxed">
              {volumeSummary.period
                ? `خلاصه عملکرد مالی، وضعیت شبکه و سفارش‌های دوره ${volumeSummary.period}`
                : 'خلاصه عملکرد مالی، وضعیت شبکه و سفارش‌های شما'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/orders/create"
              className="h-10.5 px-5 rounded-xl bg-gradient-to-l from-[#3867E8] to-[#2c55cc] hover:from-[#4775f5] hover:to-[#325ed9] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-[0_8px_22px_-6px_rgba(56,103,232,0.75)] hover:-translate-y-0.5 transition-all whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>ثبت سفارش جدید</span>
            </Link>
            <Link
              to="/wallet"
              className="h-10.5 px-4 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-white text-sm font-medium inline-flex items-center gap-2 backdrop-blur-xs transition-all whitespace-nowrap"
            >
              <Wallet className="w-4 h-4 text-[#5CEAD5]" />
              <span>کیف پول</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Quick Actions Strip */}
      <section aria-label="دسترسی سریع" className="surface-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold text-[#475569]">اقدامات سریع عملیات عضو</span>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/orders/create"
              className="h-9.5 px-3.5 rounded-xl bg-[#3867E8]/10 text-[#254EC0] border border-[#3867E8]/15 hover:bg-[#3867E8]/16 text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>ایجاد سفارش جدید</span>
            </Link>
            <button
              type="button"
              onClick={() => setCustomerModalOpen(true)}
              className="h-9.5 px-3.5 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] text-[#152238] hover:border-[#3867E8]/40 hover:bg-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#3867E8]" />
              <span>افزودن مشتری</span>
            </button>
            <Link
              to="/wallet/top-up"
              className="h-9.5 px-3.5 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] text-[#152238] hover:border-[#159B76]/40 hover:bg-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
            >
              <ArrowDownLeft className="w-3.5 h-3.5 text-[#159B76]" />
              <span>شارژ کیف پول</span>
            </Link>
            <Link
              to="/payouts"
              className="h-9.5 px-3.5 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] text-[#152238] hover:border-[#E6A23C]/50 hover:bg-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
            >
              <ArrowUpLeft className="w-3.5 h-3.5 text-[#D18B22]" />
              <span>درخواست برداشت</span>
            </Link>
            <Link
              to="/network"
              className="h-9.5 px-3.5 rounded-xl bg-[#19A995]/12 text-[#0F7668] border border-[#19A995]/20 hover:bg-[#19A995]/20 text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
            >
              <Network className="w-3.5 h-3.5" />
              <span>مشاهده شبکه</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Financial Overview */}
      <section aria-labelledby="financial-overview-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="financial-overview-heading" className="text-sm font-semibold text-[#182230]">
            نمای کلی مالی
          </h2>
          <Link to="/wallet" className="text-xs font-medium text-[#3867E8] hover:underline inline-flex items-center gap-1">
            <span>جزئیات کیف پول</span>
            <ChevronLeft className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="موجودی فعلی کیف پول"
            value={<MoneyDisplay amount={walletSummary ? walletSummary.balance : wallet.balance} size="lg" />}
            subtext="قابل استفاده برای ثبت سفارش یا درخواست برداشت"
            icon={Wallet}
            accent="navy"
          />
          <StatCard
            label="مجموع پورسانت واریزشده به کیف پول"
            value={<MoneyDisplay amount={totalCommissionCredited} size="lg" tone="royal" />}
            subtext="بر اساس دفتر کل تراکنش‌های کیف پول"
            icon={Percent}
            accent="royal"
          />
          <StatCard
            label="کل سود خرده‌فروشی واریزشده به کیف پول"
            value={<MoneyDisplay amount={totalRetailProfitCredited} size="lg" tone="success" />}
            subtext="حاصل از سفارش‌های تحویل‌شده با لینک پرداخت عمومی"
            icon={TrendingUp}
            accent="success"
          />
          <StatCard
            label="درخواست‌های برداشت در انتظار"
            value={
              <span className="font-numeric">
                {pendingPayoutsSummary.count}{' '}
                <span className="text-xs font-normal text-[#64748B]">درخواست</span>
              </span>
            }
            subtext={
              pendingPayoutsSummary.count > 0
                ? `مجموع: ${formatNumber(pendingPayoutsSummary.total)} تومان`
                : 'درخواست بازی ثبت نشده است'
            }
            icon={Clock}
            accent="warning"
          />
        </div>
      </section>

      {/* Network & Sales Overview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-6 space-y-3" aria-labelledby="network-overview-heading">
          <div className="flex items-center justify-between">
            <h2 id="network-overview-heading" className="text-sm font-semibold text-[#182230]">
              نمای کلی شبکه و رتبه
            </h2>
            <Link to="/network" className="text-xs font-medium text-[#3867E8] hover:underline inline-flex items-center gap-1">
              <span>درخت شبکه</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <StatCard
              label="معرفی‌های مستقیم"
              value={<span className="font-numeric">{networkSummary.directCount} نفر</span>}
              subtext="اعضای سطح اول ثبت‌شده با کد معرف شما"
              icon={Users}
              accent="teal"
            />
            <StatCard
              label="کل اعضای شبکه زیرمجموعه"
              value={<span className="font-numeric">{networkSummary.totalMembers} نفر</span>}
              subtext={`${networkSummary.activeMembers} عضو فعال در ${networkSummary.maxDepth} سطح`}
              icon={Network}
              accent="teal"
            />
            <StatCard
              label="رتبه فعلی شما"
              value={volumeSummary.currentRank?.name || 'بدون رتبه'}
              subtext={
                volumeSummary.currentRank
                  ? `سطح ${volumeSummary.currentRank.tierOrder}${volumeSummary.period ? ` · دوره ${volumeSummary.period}` : ''}`
                  : volumeSummary.period
                    ? `دوره ${volumeSummary.period}`
                    : 'هنوز رتبه‌ای ثبت نشده است'
              }
              icon={Award}
              accent="royal"
            />
            <StatCard
              label="حجم فروش شخصی دوره جاری (PBV)"
              value={<span className="font-numeric text-[#19A995]">{formatNumber(volumeSummary.personalBv)} BV</span>}
              subtext={
                volumeSummary.nextRank
                  ? `هدف رتبه بعدی: ${formatNumber(volumeSummary.nextRank.requiredPbv)} BV`
                  : volumeSummary.minMonthlyPbv !== null
                    ? `حداقل PBV ماهانه: ${formatNumber(volumeSummary.minMonthlyPbv)} BV`
                    : `حجم کل تیم: ${formatNumber(volumeSummary.teamBv)} BV`
              }
              icon={BarChart3}
              accent="navy"
            />
          </div>
        </section>

        <section className="xl:col-span-6 space-y-3" aria-labelledby="sales-overview-heading">
          <div className="flex items-center justify-between">
            <h2 id="sales-overview-heading" className="text-sm font-semibold text-[#182230]">
              نمای کلی سفارش‌ها
            </h2>
            <Link to="/orders" className="text-xs font-medium text-[#3867E8] hover:underline inline-flex items-center gap-1">
              <span>مشاهده همه سفارش‌ها</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="surface-card surface-card-interactive p-4 border-t-[3px] border-t-[#152238]">
              <p className="text-xs font-medium text-[#64748B]">کل سفارش‌ها</p>
              <p className="mt-2 text-2xl font-bold font-numeric text-[#152238]">{salesStats.total}</p>
            </div>
            <div className="surface-card surface-card-interactive p-4 border-t-[3px] border-t-[#E6A23C]">
              <p className="text-xs font-medium text-[#64748B]">در انتظار پرداخت</p>
              <p className="mt-2 text-2xl font-bold font-numeric text-[#A56A0F]">{salesStats.pending}</p>
            </div>
            <div className="surface-card surface-card-interactive p-4 border-t-[3px] border-t-[#159B76]">
              <p className="text-xs font-medium text-[#64748B]">تحویل‌شده</p>
              <p className="mt-2 text-2xl font-bold font-numeric text-[#159B76]">{salesStats.delivered}</p>
            </div>
            <div className="surface-card surface-card-interactive p-4 border-t-[3px] border-t-[#94A3B8]">
              <p className="text-xs font-medium text-[#64748B]">لغوشده</p>
              <p className="mt-2 text-2xl font-bold font-numeric text-[#64748B]">{salesStats.cancelled}</p>
            </div>
          </div>

          <CompactPerformanceChart series={performanceSeries} />
        </section>
      </div>

      {/* Recent Activity Section */}
      <section className="surface-card overflow-hidden">
        <div className="px-5 pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#182230]">فعالیت‌های اخیر</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              آخرین سفارش‌ها، تراکنش‌های کیف پول، رکوردهای پورسانت و عضویت‌های مجاز شبکه
            </p>
          </div>
        </div>

        <div className="px-5 mt-2">
          <Tabs
            activeTab={activityTab}
            onChange={setActivityTab}
            tabs={[
              { id: 'orders', label: 'سفارش‌های اخیر', count: Math.min(orders.length, 5) },
              { id: 'transactions', label: 'تراکنش‌های کیف پول', count: Math.min(transactions.length, 5) },
              { id: 'commissions', label: 'پورسانت‌های اخیر', count: Math.min(commissions.length, 5) },
              { id: 'network', label: 'عضویت‌های جدید شبکه', count: recentRegistrations.length },
            ]}
          />
        </div>

        <div className="p-5">
          {activityTab === 'orders' && (
            orders.length === 0 ? (
              <EmptyState
                title="سفارشی ثبت نشده است"
                description="اولین سفارش مشتری خود را از طریق ویزارد ثبت سفارش ایجاد کنید."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse">
                  <thead>
                    <tr className="border-b border-[#E3E8F0] text-xs text-[#64748B]">
                      <th className="py-2.5 pe-4 text-start font-semibold whitespace-nowrap">شماره سفارش</th>
                      <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">مشتری</th>
                      <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">تاریخ</th>
                      <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">مبلغ مشتری</th>
                      <th className="py-2.5 ps-3 text-start font-semibold whitespace-nowrap">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E8F0] text-sm">
                    {orders.slice(0, 5).map((ord) => (
                      <tr
                        key={ord.id}
                        onClick={() => navigate(`/orders/${ord.id}`)}
                        className="hover:bg-[#F5F7FB] cursor-pointer transition-colors"
                      >
                        <td className="py-3 pe-4 text-start font-numeric font-medium text-[#3867E8] whitespace-nowrap">
                          <span dir="ltr" className="inline-block">
                            {ord.orderNumber || ord.id}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-medium text-[#182230] whitespace-nowrap">{ord.customerName}</td>
                        <td className="py-3 px-3 font-numeric text-xs text-[#64748B] whitespace-nowrap">{ord.createdAt}</td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <MoneyDisplay amount={ord.totalRetailPrice} size="sm" />
                        </td>
                        <td className="py-3 ps-3 whitespace-nowrap">
                          <StatusBadge status={ord.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activityTab === 'transactions' && (
            transactions.length === 0 ? (
              <EmptyState
                title="هنوز تراکنشی ثبت نشده است"
                description="پس از شارژ کیف پول، واریز پورسانت یا سود خرده‌فروشی، تراکنش‌ها اینجا نمایش داده می‌شوند."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse">
                  <thead>
                    <tr className="border-b border-[#E3E8F0] text-xs text-[#64748B]">
                      <th className="py-2.5 pe-4 text-start font-semibold whitespace-nowrap">شناسه تراکنش</th>
                      <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">نوع</th>
                      <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">شرح</th>
                      <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">مبلغ</th>
                      <th className="py-2.5 ps-3 text-start font-semibold whitespace-nowrap">تاریخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E8F0] text-sm">
                    {transactions.slice(0, 5).map((tx) => (
                      <tr key={tx.id} className="hover:bg-[#F5F7FB]/60 transition-colors">
                        <td className="py-3 pe-4 text-start font-numeric text-xs text-[#64748B] whitespace-nowrap">
                          <span dir="ltr" className="inline-block">
                            #{tx.id}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <StatusBadge status={tx.type} />
                        </td>
                        <td className="py-3 px-3 text-[#182230] max-w-md truncate">{tx.description}</td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <MoneyDisplay
                            amount={tx.type === 'CREDIT' ? tx.amount : -tx.amount}
                            showSign
                            size="sm"
                            tone={tx.type === 'CREDIT' ? 'success' : 'danger'}
                          />
                        </td>
                        <td className="py-3 ps-3 font-numeric text-xs text-[#64748B] whitespace-nowrap">{tx.createdAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activityTab === 'commissions' && (
            commissions.length === 0 ? (
              <EmptyState
                title="هنوز پورسانتی ثبت نشده است"
                description="پس از محاسبه چرخه‌های ماهانه، رکوردهای پورسانت شما اینجا نمایش داده می‌شوند."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse">
                  <thead>
                    <tr className="border-b border-[#E3E8F0] text-xs text-[#64748B]">
                      <th className="py-2.5 pe-4 text-start font-semibold whitespace-nowrap">شناسه</th>
                      <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">نوع پورسانت</th>
                      <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">دوره</th>
                      <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">مبلغ محاسبه‌شده</th>
                      <th className="py-2.5 ps-3 text-start font-semibold whitespace-nowrap">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E8F0] text-sm">
                    {commissions.slice(0, 5).map((item) => (
                      <tr
                        key={item.id}
                        onClick={() => navigate('/commissions')}
                        className="hover:bg-[#F5F7FB] cursor-pointer transition-colors"
                      >
                        <td className="py-3 pe-4 text-start font-numeric text-xs text-[#64748B] whitespace-nowrap">
                          <span dir="ltr" className="inline-block">
                            #{item.id}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-medium text-[#182230] whitespace-nowrap">{item.typeLabel}</td>
                        <td className="py-3 px-3 text-start text-xs font-numeric text-[#64748B] whitespace-nowrap">
                          <span dir="ltr" className="inline-block">
                            {item.cycleLabel}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <MoneyDisplay amount={item.amount} size="sm" tone="royal" />
                        </td>
                        <td className="py-3 ps-3 whitespace-nowrap">
                          <StatusBadge
                            status={item.status}
                            customLabel={COMMISSION_STATUS_LABELS[item.status] || item.status}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activityTab === 'network' && (
            recentRegistrations.length === 0 ? (
              <EmptyState
                title="هنوز عضوی در زیرمجموعه شما ثبت نشده است"
                description="پس از عضویت افراد جدید با کد معرف شما، عضویت‌های تازه اینجا نمایش داده می‌شوند."
              />
            ) : (
              <div className="divide-y divide-[#E3E8F0]">
                {recentRegistrations.map((member) => (
                  <div
                    key={member.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#182230]">{member.fullName}</p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        سطح {member.level} · حامی مستقیم: {member.sponsorName} · رتبه: {member.rank}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-[#64748B] font-numeric">{member.joinDate}</span>
                      <StatusBadge status={member.status} />
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </section>

      <CustomerFormModal
        open={customerModalOpen}
        onClose={() => setCustomerModalOpen(false)}
        onSubmit={handleQuickAddCustomer}
      />
    </div>
  );
}
