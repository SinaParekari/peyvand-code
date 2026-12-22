import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, TrendingUp, BarChart3, History, Info, RefreshCw } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatCard from '../../components/common/StatCard.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import {
  commissionApiService,
  normalizeVolumeSummary,
} from '../../services/commissionApiService.js';
import { calculateRankProgress } from '../../utils/orderMath.js';
import { formatNumber } from '../../utils/formatters.js';

export default function RankPage() {
  const [volume, setVolume] = useState(() => normalizeVolumeSummary(null));
  const [volumeError, setVolumeError] = useState('');
  const [snapshots, setSnapshots] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadRankData = useCallback(async () => {
    setLoading(true);
    setVolumeError('');
    const [volRes, snapRes] = await Promise.all([
      commissionApiService.getVolumeSummary(),
      commissionApiService.listSnapshots({ page: 1 }),
    ]);

    if (volRes.ok) {
      setVolume(volRes.volume);
    } else {
      setVolumeError(volRes.message || 'خطا در دریافت حجم فروش جاری.');
    }

    if (snapRes.ok) {
      setSnapshots(snapRes.results);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadRankData();
  }, [loadRankData]);

  const latestSnapshot = snapshots[0] || null;
  const previousSnapshot = snapshots[1] || null;

  const currentRankLabel =
    volume.currentRank?.name ||
    (latestSnapshot?.rankAchieved && latestSnapshot.rankAchieved !== '—'
      ? latestSnapshot.rankAchieved
      : 'بدون رتبه');

  const nextRankRequirements = useMemo(() => {
    if (!volume.nextRank) return [];
    return [
      {
        id: 'req-pbv',
        label: 'حجم فروش شخصی دوره (PBV)',
        current: volume.personalBv,
        target: volume.nextRank.requiredPbv,
        unit: 'BV',
      },
      {
        id: 'req-gbv',
        label: 'حجم فروش گروهی سطوح ۱ تا ۳ (Group BV)',
        current: volume.groupBvDepth3,
        target: volume.nextRank.requiredGroupBv,
        unit: 'BV',
      },
      {
        id: 'req-legs',
        label: 'تعداد اعضای مستقیم فعال',
        current: volume.activeDirectCount,
        target: volume.nextRank.requiredQualifiedFrontline,
        unit: 'نفر',
      },
    ];
  }, [volume]);

  const historyColumns = [
    {
      key: 'cycleLabel',
      label: 'چرخه ماهانه',
      render: (row) => (
        <span className="font-semibold font-numeric text-[#182230]" dir="ltr">
          {row.cycleLabel}
        </span>
      ),
    },
    {
      key: 'rankAchieved',
      label: 'رتبه کسب‌شده (اسنپ‌شات)',
      render: (row) => <span className="font-medium text-[#3867E8]">{row.rankAchieved}</span>,
    },
    {
      key: 'qualified',
      label: 'واجد شرایط',
      render: (row) => (
        <StatusBadge
          status={row.qualified ? 'ACTIVE' : 'INACTIVE'}
          customLabel={row.qualified ? 'واجد شرایط' : 'غیرواجد شرایط'}
        />
      ),
    },
    {
      key: 'snapshotDate',
      label: 'تاریخ ثبت اسنپ‌شات',
      render: (row) => <span className="font-numeric text-xs text-[#64748B]">{row.snapshotDate}</span>,
    },
    {
      key: 'personalBv',
      label: 'حجم شخصی (PBV)',
      render: (row) => (
        <span className="font-numeric font-medium text-[#182230]">
          {formatNumber(row.personalBv)} BV
        </span>
      ),
    },
    {
      key: 'groupBv',
      label: 'حجم گروهی (GBV)',
      render: (row) => (
        <span className="font-numeric font-medium text-[#19A995]">
          {formatNumber(row.groupBv)} BV
        </span>
      ),
    },
    {
      key: 'qualifiedFrontlineCount',
      label: 'خط اول واجد شرایط',
      render: (row) => (
        <span className="font-numeric text-[#182230]">
          {row.qualifiedFrontlineCount} نفر
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="رتبه من"
        subtitle="وضعیت رتبه فعلی، شاخص‌های حجم فروش دوره جاری (VolumeEngine)، پیشرفت به سوی رتبه بعدی و اسنپ‌شات‌های تاریخی."
        actions={
          <button
            type="button"
            onClick={loadRankData}
            disabled={loading}
            className="h-9.5 px-4 rounded-xl bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] hover:border-[#CBD5E1] text-xs font-semibold text-[#152238] inline-flex items-center gap-1.5 shadow-2xs transition-all disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#3867E8] ${loading ? 'animate-spin' : ''}`} />
            <span>بروزرسانی</span>
          </button>
        }
      />

      {volumeError && <AuthAlert type="error" message={volumeError} />}

      {/* Current Rank Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="رتبه فعلی شما"
          value={currentRankLabel}
          subtext={
            volume.currentRank
              ? `سطح ${volume.currentRank.tierOrder}`
              : latestSnapshot
                ? `دوره ${latestSnapshot.cycleLabel}`
                : 'هنوز رتبه‌ای ثبت نشده است'
          }
          icon={Award}
          accent="navy"
        />
        <StatCard
          label="وضعیت احراز شرایط"
          value={
            latestSnapshot
              ? latestSnapshot.qualified
                ? 'واجد شرایط'
                : 'غیرواجد شرایط'
              : volume.period
                ? 'در حال بررسی'
                : 'نامشخص'
          }
          subtext={
            latestSnapshot
              ? `اسنپ‌شات ${latestSnapshot.cycleLabel}`
              : volume.period
                ? `دوره ${volume.period}`
                : 'در انتظار ایجاد چرخه ماهانه'
          }
          icon={TrendingUp}
          accent="royal"
        />
        <StatCard
          label="حجم فروش شخصی دوره (PBV)"
          value={
            <span className="font-numeric text-[#19A995]">
              {formatNumber(volume.personalBv)} BV
            </span>
          }
          subtext={
            volume.eligibleOrdersCount > 0
              ? `${volume.eligibleOrdersCount} سفارش مشمول در دوره ${volume.period || '—'}`
              : previousSnapshot
                ? `دوره قبلی (${previousSnapshot.cycleLabel}): ${formatNumber(previousSnapshot.personalBv)} BV`
                : 'هنوز سفارش مشمولی در این دوره ثبت نشده است'
          }
          icon={BarChart3}
          accent="teal"
        />
        <StatCard
          label="حجم فروش تیمی (Team BV)"
          value={
            <span className="font-numeric">
              {formatNumber(volume.teamBv)} BV
            </span>
          }
          subtext={`گروهی (سطوح ۱ تا ۳): ${formatNumber(volume.groupBvDepth3)} BV · کل: ${formatNumber(volume.totalBv)} BV`}
          icon={BarChart3}
          accent="success"
        />
      </div>

      {/* Progress Toward Next Rank */}
      <section className="surface-card p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E3E8F0]">
          <div>
            <h2 className="text-base font-bold text-[#152238]">
              {volume.nextRank ? (
                <>
                  پیشرفت به سوی رتبه بعدی:{' '}
                  <span className="text-[#3867E8]">{volume.nextRank.name}</span>
                </>
              ) : (
                'وضعیت پیشرفت رتبه'
              )}
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              شاخص‌های زنده محاسبه‌شده از سفارش‌های مشمول و ساختار فعلی شبکه
            </p>
          </div>
          {volume.period && (
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#3867E8]/10 text-[#254EC0] text-xs font-semibold font-numeric" dir="ltr">
              دوره {volume.period}
            </span>
          )}
        </div>

        {volume.nextRank ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {nextRankRequirements.map((req) => {
              const percent = calculateRankProgress(req.current, req.target);
              const remaining = Math.max(0, req.target - req.current);

              return (
                <div key={req.id} className="p-4.5 rounded-2xl bg-gradient-to-b from-[#F8FAFD] to-[#F2F5FA] border border-[#E3E8F0] hover:border-[#CBD5E1] transition-colors space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-[#152238] leading-snug">
                      {req.label}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-numeric shrink-0 ${
                      percent >= 100
                        ? 'bg-[#159B76]/12 text-[#0E7458]'
                        : 'bg-[#3867E8]/12 text-[#254EC0]'
                    }`}>
                      {percent}٪
                    </span>
                  </div>

                  <div
                    role="progressbar"
                    aria-valuenow={percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={req.label}
                    className="w-full h-3 rounded-full bg-[#E3E8F0] overflow-hidden shadow-inner"
                  >
                    <div
                      style={{ width: `${percent}%` }}
                      className={`h-full rounded-full transition-all duration-500 ${
                        percent >= 100
                          ? 'bg-gradient-to-l from-[#159B76] to-[#2FD1A6]'
                          : 'bg-gradient-to-l from-[#3867E8] to-[#19A995]'
                      }`}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#64748B]">
                    <span className="font-numeric">
                      فعلی: <strong className="text-[#182230]">{formatNumber(req.current)}</strong> {req.unit}
                    </span>
                    <span className="font-numeric">
                      هدف: <strong className="text-[#182230]">{formatNumber(req.target)}</strong> {req.unit}
                    </span>
                  </div>

                  <p className="text-[11px] text-[#64748B]">
                    {remaining === 0
                      ? 'شرط این شاخص تکمیل شده است.'
                      : `باقی‌مانده تا تکمیل: ${formatNumber(remaining)} ${req.unit}`}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] text-sm text-[#64748B]">
            {volume.currentRank
              ? 'شما در بالاترین رتبه تعریف‌شده در سیستم قرار دارید.'
              : 'هنوز پیکربندی فعال رتبه‌ها (RankTierConfig) در سامانه تعریف نشده است.'}
          </div>
        )}
      </section>

      {/* Historical Rank Snapshots */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#152238]" />
            <h2 className="text-base font-semibold text-[#182230]">تاریخچه اسنپ‌شات‌های رتبه</h2>
          </div>
        </div>

        <div className="bg-[#3867E8]/[0.05] border border-[#3867E8]/15 rounded-2xl p-4 flex items-start gap-3 text-xs text-[#475569] leading-relaxed">
          <Info className="w-4 h-4 text-[#3867E8] shrink-0 mt-0.5" />
          <span>
            سوابق زیر به صورت <strong>اسنپ‌شات‌های تاریخی ذخیره‌شده</strong> در پایان هر چرخه ماهانه نگهداری می‌شوند و در صورت تغییر تنظیمات رتبه‌بندی در آینده، مجدداً بازمحاسبه نمی‌گردند.
          </span>
        </div>

        <DataTable
          columns={historyColumns}
          data={snapshots}
          loading={loading}
          emptyTitle="اسنپ‌شات ماهانه‌ای ثبت نشده است"
          emptyDescription="پس از پردازش اولین چرخه ماهانه پورسانت، اسنپ‌شات رتبه و عملکرد شما اینجا نمایش داده می‌شود."
        />
      </section>
    </div>
  );
}
