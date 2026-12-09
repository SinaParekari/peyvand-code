import React, { useMemo, useState } from 'react';
import { Percent, Layers, Award, Info, Eye } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatCard from '../../components/common/StatCard.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { FormSelect } from '../../components/forms/FormControls.jsx';
import { commissionService } from '../../services/memberServices.js';

export default function CommissionsPage() {
  const cycles = useMemo(() => commissionService.getCycles(), []);
  const allCommissions = useMemo(() => commissionService.getCommissions(), []);

  const [selectedCycle, setSelectedCycle] = useState(cycles[0]?.id || 'ALL');
  const [selectedType, setSelectedType] = useState('ALL');
  const [selectedEntry, setSelectedEntry] = useState(null);

  const cycleCommissions = useMemo(() => {
    return allCommissions.filter((c) => {
      if (selectedCycle !== 'ALL' && c.cycleId !== selectedCycle) return false;
      return true;
    });
  }, [allCommissions, selectedCycle]);

  const filteredCommissions = useMemo(() => {
    return cycleCommissions.filter((c) => {
      if (selectedType !== 'ALL' && c.type !== selectedType) return false;
      return true;
    });
  }, [cycleCommissions, selectedType]);

  const summary = useMemo(() => {
    return cycleCommissions.reduce(
      (acc, item) => {
        acc.total += item.amount;
        if (item.type === 'UNILEVEL') acc.unilevel += item.amount;
        if (item.type === 'MATCHING_BONUS') acc.matching += item.amount;
        if (item.type === 'LEADERSHIP_BONUS') acc.other += item.amount;
        return acc;
      },
      { total: 0, unilevel: 0, matching: 0, other: 0 }
    );
  }, [cycleCommissions]);

  const columns = [
    {
      key: 'id',
      label: 'شناسه رکورد',
      render: (row) => (
        <span className="font-numeric text-xs font-medium text-[#3867E8]" dir="ltr">
          {row.id}
        </span>
      ),
    },
    {
      key: 'typeLabel',
      label: 'نوع پورسانت',
      render: (row) => <span className="font-medium text-[#182230]">{row.typeLabel}</span>,
    },
    {
      key: 'amount',
      label: 'مبلغ محاسبه‌شده',
      render: (row) => <MoneyDisplay amount={row.amount} size="sm" tone="royal" />,
    },
    {
      key: 'sourceSummary',
      label: 'منبع محاسبه',
      render: (row) => (
        <span className="text-xs text-[#64748B] max-w-xs block truncate">{row.sourceSummary}</span>
      ),
    },
    {
      key: 'cycleLabel',
      label: 'دوره ماهانه',
      render: (row) => <span className="text-xs text-[#182230]">{row.cycleLabel}</span>,
    },
    {
      key: 'rankSnapshot',
      label: 'اسنپ‌شات رتبه',
      render: (row) => <span className="text-xs text-[#64748B]">{row.rankSnapshot}</span>,
    },
    {
      key: 'calculationDate',
      label: 'تاریخ محاسبه',
      render: (row) => <span className="font-numeric text-xs text-[#64748B]">{row.calculationDate}</span>,
    },
    {
      key: 'walletCreditStatus',
      label: 'وضعیت تسویه کیف پول',
      render: (row) => <StatusBadge status={row.walletCreditStatus} />,
    },
    {
      key: 'actions',
      label: 'جزئیات',
      align: 'end',
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedEntry(row);
          }}
          aria-label={`مشاهده جزئیات پورسانت ${row.id}`}
          className="h-8 px-2.5 rounded-md border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1"
        >
          <Eye className="w-3.5 h-3.5 text-[#3867E8]" />
          <span>مشاهده</span>
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="پورسانت‌های من"
        subtitle="سوابق پورسانت‌های محاسبه‌شده بر اساس قوانین شبکه و چرخه‌های ماهانه پیوند."
      />

      {/* Explicit Distinction Notice */}
      <div className="bg-white border border-[#3867E8]/25 rounded-xl p-4 flex items-start gap-3 text-xs text-[#182230] leading-relaxed">
        <Info className="w-4 h-4 text-[#3867E8] shrink-0 mt-0.5" />
        <span>
          <strong>تمایز محاسبه پورسانت و تراکنش کیف پول:</strong> رکوردهای این صفحه نتیجه محاسبات پورسانت در هر چرخه ماهانه هستند و با تراکنش‌های واقعی کیف پول تفاوت دارند. واریز وجه به کیف پول پس از نهایی‌سازی چرخه به عنوان یک تراکنش مستقل در بخش «کیف پول من» ثبت می‌شود.
        </span>
      </div>

      {/* Period Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="مجموع پورسانت دوره انتخاب‌شده"
          value={<MoneyDisplay amount={summary.total} size="lg" />}
          subtext={
            selectedCycle === 'ALL'
              ? 'مجموع تمام دوره‌های ثبت‌شده'
              : cycles.find((c) => c.id === selectedCycle)?.label
          }
          icon={Percent}
          accent="navy"
        />
        <StatCard
          label="پورسانت تک‌سطحی (Unilevel)"
          value={<MoneyDisplay amount={summary.unilevel} size="lg" tone="royal" />}
          subtext="محاسبه‌شده از فروش سطوح زیرمجموعه"
          icon={Layers}
          accent="royal"
        />
        <StatCard
          label="پاداش همتراز (Matching Bonus)"
          value={<MoneyDisplay amount={summary.matching} size="lg" tone="teal" />}
          subtext="درصد همتراز از پورسانت اعضای مستقیم"
          icon={Award}
          accent="teal"
        />
        <StatCard
          label="سایر پاداش‌ها (راهبری تیم)"
          value={<MoneyDisplay amount={summary.other} size="lg" tone="success" />}
          subtext="پاداش حفظ تعادل شاخه‌های فعال"
          icon={Award}
          accent="success"
        />
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E3E8F0] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
        <FormSelect
          id="commission-cycle"
          label="چرخه ماهانه"
          value={selectedCycle}
          onChange={(e) => setSelectedCycle(e.target.value)}
          options={[
            { value: 'ALL', label: 'همه دوره‌ها' },
            ...cycles.map((c) => ({ value: c.id, label: c.label })),
          ]}
        />
        <FormSelect
          id="commission-type"
          label="نوع پورسانت"
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
          options={[
            { value: 'ALL', label: 'همه انواع پورسانت' },
            { value: 'UNILEVEL', label: 'پورسانت تک‌سطحی (Unilevel)' },
            { value: 'MATCHING_BONUS', label: 'پاداش همتراز (Matching Bonus)' },
            { value: 'LEADERSHIP_BONUS', label: 'پاداش راهبری تیم' },
          ]}
        />
        <div className="text-xs text-[#64748B] sm:text-end pb-2">
          تعداد رکوردهای نمایش‌داده‌شده:{' '}
          <strong className="font-numeric text-[#182230]">{filteredCommissions.length}</strong>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredCommissions}
        onRowClick={setSelectedEntry}
        emptyTitle="رکورد پورسانتی در این فیلتر وجود ندارد"
        emptyDescription="چرخه ماهانه یا نوع پورسانت دیگری را انتخاب کنید."
      />

      {/* Commission Detail Modal */}
      <Modal
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title={`جزئیات پورسانت ${selectedEntry?.id || ''}`}
        subtitle={`دوره ماهانه: ${selectedEntry?.cycleLabel || ''}`}
      >
        {selectedEntry && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">نوع پورسانت</span>
              <span className="font-semibold text-[#182230]">{selectedEntry.typeLabel}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">مبلغ محاسبه‌شده</span>
              <MoneyDisplay amount={selectedEntry.amount} size="md" tone="royal" />
            </div>
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">سطح اعمال‌شده</span>
              <span className="font-numeric font-medium text-[#182230]">
                سطح {selectedEntry.level}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">اسنپ‌شات رتبه در زمان محاسبه</span>
              <span className="font-medium text-[#182230]">{selectedEntry.rankSnapshot}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">وضعیت واریز به کیف پول</span>
              <StatusBadge status={selectedEntry.walletCreditStatus} />
            </div>
            {selectedEntry.walletTxId && (
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">شناسه تراکنش واریز در کیف پول</span>
                <span className="font-numeric font-medium text-[#159B76]" dir="ltr">
                  {selectedEntry.walletTxId}
                </span>
              </div>
            )}
            <div className="pt-2">
              <span className="text-xs font-semibold text-[#64748B] block mb-1.5">منبع و شرح محاسبه</span>
              <div className="p-3.5 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] space-y-1.5 text-xs text-[#182230] leading-relaxed">
                <p className="font-medium">{selectedEntry.sourceSummary}</p>
                <p className="text-[#64748B]">{selectedEntry.calculationDetails}</p>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
