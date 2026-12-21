import React, { useEffect, useMemo, useState } from 'react';
import { Award, TrendingUp, BarChart3, History, Info } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatCard from '../../components/common/StatCard.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { networkService } from '../../services/memberServices.js';
import { commissionApiService } from '../../services/commissionApiService.js';
import { calculateRankProgress } from '../../utils/orderMath.js';
import { formatNumber } from '../../utils/formatters.js';

export default function RankPage() {
  const rankData = useMemo(() => networkService.getRankData(), []);
  const [snapshots, setSnapshots] = useState([]);
  const [snapshotsLoading, setSnapshotsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    commissionApiService.listSnapshots({ page: 1 }).then((res) => {
      if (!active) return;
      if (res.ok) {
        setSnapshots(res.results);
      }
      setSnapshotsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const latestSnapshot = snapshots[0] || null;
  const previousSnapshot = snapshots[1] || null;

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
        subtitle="وضعیت رتبه فعلی، شاخص‌های حجم فروش دوره جاری، پیشرفت به سوی رتبه بعدی و اسنپ‌شات‌های تاریخی."
      />

      {/* Current Rank Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="رتبه فعلی شما"
          value={latestSnapshot?.rankAchieved !== '—' && latestSnapshot?.rankAchieved ? latestSnapshot.rankAchieved : 'بدون رتبه'}
          subtext={
            latestSnapshot
              ? `دوره ${latestSnapshot.cycleLabel} · ثبت‌شده در ${latestSnapshot.snapshotDate}`
              : 'هنوز اسنپ‌شاتی ثبت نشده است'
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
              : 'نامشخص'
          }
          subtext={latestSnapshot ? `دوره ${latestSnapshot.cycleLabel}` : 'در انتظار محاسبه چرخه'}
          icon={TrendingUp}
          accent="royal"
        />
        <StatCard
          label="حجم فروش شخصی دوره (PBV)"
          value={
            <span className="font-numeric text-[#19A995]">
              {formatNumber(latestSnapshot?.personalBv ?? 0)} BV
            </span>
          }
          subtext={
            previousSnapshot
              ? `دوره قبلی (${previousSnapshot.cycleLabel}): ${formatNumber(previousSnapshot.personalBv)} BV`
              : 'اولین دوره ثبت‌شده'
          }
          icon={BarChart3}
          accent="teal"
        />
        <StatCard
          label="حجم فروش گروهی (Group BV)"
          value={
            <span className="font-numeric">
              {formatNumber(latestSnapshot?.groupBv ?? 0)} BV
            </span>
          }
          subtext={`${latestSnapshot?.qualifiedFrontlineCount ?? 0} خط اول واجد شرایط در دوره جاری`}
          icon={BarChart3}
          accent="success"
        />
      </div>

      {/* Progress Toward Next Rank */}
      <section className="bg-white border border-[#E3E8F0] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E3E8F0]">
          <div>
            <h2 className="text-base font-semibold text-[#182230]">
              پیشرفت به سوی رتبه بعدی: <span className="text-[#3867E8]">{rankData.nextRank.name}</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              شاخص‌های مورد نیاز برای ارتقا در پایان چرخه ماهانه جاری
            </p>
          </div>
          <span className="text-xs text-[#64748B] font-numeric">
            {rankData.currentPeriodRank.cycleLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {rankData.nextRank.requirements.map((req) => {
            const percent = calculateRankProgress(req.current, req.target);
            const remaining = Math.max(0, req.target - req.current);

            return (
              <div key={req.id} className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-[#182230] leading-snug">
                    {req.label}
                  </span>
                  <span className="text-xs font-bold font-numeric text-[#3867E8] shrink-0">
                    {percent}٪
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-valuenow={percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={req.label}
                  className="w-full h-2.5 rounded-full bg-[#E3E8F0] overflow-hidden"
                >
                  <div
                    style={{ width: `${percent}%` }}
                    className={`h-full rounded-full transition-all ${
                      percent >= 100 ? 'bg-[#159B76]' : 'bg-[#3867E8]'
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
      </section>

      {/* Historical Rank Snapshots */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#152238]" />
            <h2 className="text-base font-semibold text-[#182230]">تاریخچه اسنپ‌شات‌های رتبه</h2>
          </div>
        </div>

        <div className="bg-white border border-[#E3E8F0] rounded-xl p-4 flex items-start gap-2.5 text-xs text-[#64748B] leading-relaxed">
          <Info className="w-4 h-4 text-[#3867E8] shrink-0 mt-0.5" />
          <span>
            سوابق زیر به صورت <strong>اسنپ‌شات‌های تاریخی ذخیره‌شده</strong> در پایان هر چرخه ماهانه نگهداری می‌شوند و در صورت تغییر تنظیمات رتبه‌بندی در آینده، مجدداً بازمحاسبه نمی‌گردند.
          </span>
        </div>

        <DataTable
          columns={historyColumns}
          data={snapshots}
          loading={snapshotsLoading}
          emptyTitle="اسنپ‌شات ماهانه‌ای ثبت نشده است"
          emptyDescription="پس از پردازش اولین چرخه ماهانه پورسانت، اسنپ‌شات رتبه و عملکرد شما اینجا نمایش داده می‌شود."
        />
      </section>
    </div>
  );
}
