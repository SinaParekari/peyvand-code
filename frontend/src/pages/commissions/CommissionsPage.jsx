import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Eye, Info, Layers, Loader2, Percent, RefreshCw } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatCard from '../../components/common/StatCard.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { FormSelect } from '../../components/forms/FormControls.jsx';
import {
  COMMISSION_STATUS_LABELS,
  commissionApiService,
  normalizeCommissionSummary,
} from '../../services/commissionApiService.js';

const PAGE_SIZE = 20;

export default function CommissionsPage() {
  const [cycles, setCycles] = useState([]);
  const [selectedCycle, setSelectedCycle] = useState('ALL');
  const [selectedType, setSelectedType] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [page, setPage] = useState(1);

  const [summary, setSummary] = useState(() => normalizeCommissionSummary(null));
  const [summaryLoading, setSummaryLoading] = useState(true);

  const [entries, setEntries] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [selectedEntry, setSelectedEntry] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadCycles = useCallback(async () => {
    const res = await commissionApiService.listAllCycles();
    if (res.ok) {
      setCycles(res.results);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const res = await commissionApiService.getSummary({ cycle: selectedCycle });
      if (res.ok) {
        setSummary(res.summary);
      }
    } finally {
      setSummaryLoading(false);
    }
  }, [selectedCycle]);

  const loadCommissions = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await commissionApiService.listCommissions({
        cycle: selectedCycle,
        commissionType: selectedType,
        status: selectedStatus,
        page,
      });
      if (!res.ok) {
        setErrorMessage(res.message || 'خطا در دریافت فهرست پورسانت‌ها.');
        setEntries([]);
        setTotalCount(0);
        return;
      }
      setEntries(res.results);
      setTotalCount(res.count);
    } finally {
      setLoading(false);
    }
  }, [page, selectedCycle, selectedStatus, selectedType]);

  useEffect(() => {
    loadCycles();
  }, [loadCycles]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    loadCommissions();
  }, [loadCommissions]);

  const handleOpenDetail = async (row) => {
    setSelectedEntry(row);
    setDetailLoading(true);
    try {
      const res = await commissionApiService.getCommissionDetail(row.id);
      if (res.ok && res.commission) {
        setSelectedEntry(res.commission);
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const columns = [
    {
      key: 'id',
      label: 'شناسه',
      render: (row) => (
        <span className="font-numeric text-xs font-medium text-[#3867E8]" dir="ltr">
          #{row.id}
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
        <span className="text-xs text-[#64748B] max-w-xs block truncate">
          {row.sourceSummary}
        </span>
      ),
    },
    {
      key: 'cycleLabel',
      label: 'دوره ماهانه',
      render: (row) => (
        <span className="font-numeric text-xs text-[#182230]" dir="ltr">
          {row.cycleLabel}
        </span>
      ),
    },
    {
      key: 'rankSnapshot',
      label: 'اسنپ‌شات رتبه',
      render: (row) => <span className="text-xs text-[#64748B]">{row.rankSnapshot}</span>,
    },
    {
      key: 'calculationDate',
      label: 'تاریخ محاسبه',
      render: (row) => (
        <span className="font-numeric text-xs text-[#64748B]">{row.calculationDate}</span>
      ),
    },
    {
      key: 'status',
      label: 'وضعیت',
      render: (row) => (
        <StatusBadge
          status={row.status}
          customLabel={COMMISSION_STATUS_LABELS[row.status] || row.status}
        />
      ),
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
            handleOpenDetail(row);
          }}
          aria-label={`مشاهده جزئیات پورسانت ${row.id}`}
          className="h-8 px-3 rounded-lg border border-[#E3E8F0] bg-white hover:bg-[#3867E8]/[0.06] hover:border-[#3867E8]/35 text-xs font-semibold text-[#152238] inline-flex items-center gap-1 transition-all"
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
      <div className="bg-[#3867E8]/[0.05] border border-[#3867E8]/20 rounded-2xl p-4 flex items-start gap-3 text-xs text-[#1E293B] leading-relaxed">
        <Info className="w-4 h-4 text-[#3867E8] shrink-0 mt-0.5" />
        <span>
          <strong>تمایز محاسبه پورسانت و تراکنش کیف پول:</strong> رکوردهای این صفحه نتیجه محاسبات پورسانت در هر چرخه ماهانه هستند و با تراکنش‌های واقعی کیف پول تفاوت دارند. واریز وجه به کیف پول پس از تأیید و تسویه به عنوان یک تراکنش مستقل در بخش «کیف پول من» ثبت می‌شود.
        </span>
      </div>

      {/* Period Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="مجموع پورسانت دوره انتخاب‌شده"
          value={
            summaryLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#3867E8]" />
            ) : (
              <MoneyDisplay amount={summary.totalAmount} size="lg" />
            )
          }
          subtext={
            selectedCycle === 'ALL'
              ? 'مجموع تمام دوره‌های ثبت‌شده'
              : cycles.find((c) => c.id === selectedCycle)?.label || summary.period || ''
          }
          icon={Percent}
          accent="navy"
        />
        <StatCard
          label="پورسانت تک‌سطحی (Unilevel)"
          value={
            summaryLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#3867E8]" />
            ) : (
              <MoneyDisplay amount={summary.unilevel} size="lg" tone="royal" />
            )
          }
          subtext="محاسبه‌شده از فروش سطوح ۱ تا ۳"
          icon={Layers}
          accent="royal"
        />
        <StatCard
          label="پاداش همتراز (Matching Bonus)"
          value={
            summaryLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#19A995]" />
            ) : (
              <MoneyDisplay amount={summary.matching} size="lg" tone="teal" />
            )
          }
          subtext="درصد همتراز از پورسانت اعضای مستقیم"
          icon={Award}
          accent="teal"
        />
        <StatCard
          label="پاداش رتبه (Rank Bonus)"
          value={
            summaryLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#159B76]" />
            ) : (
              <MoneyDisplay amount={summary.rankBonus} size="lg" tone="success" />
            )
          }
          subtext="پاداش کسب رتبه در چرخه ماهانه"
          icon={Award}
          accent="success"
        />
      </div>

      {/* Filters */}
      <div className="surface-card p-4.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <FormSelect
          id="commission-cycle"
          label="چرخه ماهانه"
          value={selectedCycle}
          onChange={(e) => {
            setSelectedCycle(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'ALL', label: 'همه دوره‌ها' },
            ...cycles.map((c) => ({ value: c.id, label: c.label })),
          ]}
        />
        <FormSelect
          id="commission-type"
          label="نوع پورسانت"
          value={selectedType}
          onChange={(e) => {
            setSelectedType(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'ALL', label: 'همه انواع پورسانت' },
            { value: 'UNILEVEL', label: 'پورسانت تک‌سطحی (Unilevel)' },
            { value: 'MATCHING_BONUS', label: 'پاداش همتراز (Matching Bonus)' },
            { value: 'RANK_BONUS', label: 'پاداش رتبه (Rank Bonus)' },
          ]}
        />
        <FormSelect
          id="commission-status"
          label="وضعیت"
          value={selectedStatus}
          onChange={(e) => {
            setSelectedStatus(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'ALL', label: 'همه وضعیت‌ها' },
            { value: 'PENDING', label: COMMISSION_STATUS_LABELS.PENDING },
            { value: 'APPROVED', label: COMMISSION_STATUS_LABELS.APPROVED },
            { value: 'PAID', label: COMMISSION_STATUS_LABELS.PAID },
            { value: 'CANCELLED', label: COMMISSION_STATUS_LABELS.CANCELLED },
          ]}
        />
        <div className="text-xs text-[#64748B] lg:text-end pb-2">
          مجموع رکوردها:{' '}
          <strong className="font-numeric text-[#182230]">{totalCount}</strong>
        </div>
      </div>

      {errorMessage && !loading ? (
        <div className="space-y-3">
          <AuthAlert
            variant="error"
            title="خطا در دریافت پورسانت‌ها"
            message={errorMessage}
          />
          <button
            type="button"
            onClick={loadCommissions}
            className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={entries}
          loading={loading}
          onRowClick={handleOpenDetail}
          emptyTitle="رکورد پورسانتی در این فیلتر وجود ندارد"
          emptyDescription="چرخه ماهانه، نوع پورسانت یا وضعیت دیگری را انتخاب کنید."
          pagination={{
            currentPage: Math.min(page, totalPages),
            totalPages,
            totalItems: totalCount,
            pageSize: PAGE_SIZE,
            onPageChange: setPage,
          }}
        />
      )}

      {/* Commission Detail Modal */}
      <Modal
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title={`جزئیات پورسانت #${selectedEntry?.id || ''}`}
        subtitle={`دوره ماهانه: ${selectedEntry?.cycleLabel || ''}`}
      >
        {selectedEntry && (
          <div className="space-y-3 text-sm">
            {detailLoading && (
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#3867E8]" />
                <span>در حال بارگذاری جزئیات محاسبه...</span>
              </div>
            )}

            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">نوع پورسانت</span>
              <span className="font-semibold text-[#182230]">{selectedEntry.typeLabel}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">مبلغ محاسبه‌شده</span>
              <MoneyDisplay amount={selectedEntry.amount} size="md" tone="royal" />
            </div>
            {selectedEntry.level !== null && (
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">سطح اعمال‌شده</span>
                <span className="font-numeric font-medium text-[#182230]">
                  سطح {selectedEntry.level}
                </span>
              </div>
            )}
            {selectedEntry.calculationBase !== null && (
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">مبنای محاسبه</span>
                <span className="font-numeric font-medium text-[#182230]">
                  {selectedEntry.calculationBase.toLocaleString('en-US')}
                </span>
              </div>
            )}
            {selectedEntry.rate !== null && (
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">نرخ پورسانت</span>
                <span className="font-numeric font-medium text-[#182230]">
                  {(selectedEntry.rate * 100).toFixed(2)}%
                </span>
              </div>
            )}
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">اسنپ‌شات رتبه در زمان محاسبه</span>
              <span className="font-medium text-[#182230]">{selectedEntry.rankSnapshot}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
              <span className="text-[#64748B]">وضعیت پورسانت</span>
              <StatusBadge
                status={selectedEntry.status}
                customLabel={COMMISSION_STATUS_LABELS[selectedEntry.status] || selectedEntry.status}
              />
            </div>
            {selectedEntry.sourceOrderId && (
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">سفارش مبدأ</span>
                <Link
                  to={`/orders/${selectedEntry.sourceOrderId}`}
                  className="font-numeric font-medium text-[#3867E8] hover:underline"
                  dir="ltr"
                >
                  {selectedEntry.sourceOrderNumber || `#${selectedEntry.sourceOrderId}`}
                </Link>
              </div>
            )}
            {selectedEntry.walletTxId && (
              <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">شناسه تراکنش واریز در کیف پول</span>
                <span className="font-numeric font-medium text-[#159B76]" dir="ltr">
                  {selectedEntry.walletTxId}
                </span>
              </div>
            )}
            <div className="pt-2">
              <span className="text-xs font-semibold text-[#64748B] block mb-1.5">
                منبع و شرح محاسبه
              </span>
              <div className="p-3.5 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] space-y-1.5 text-xs text-[#182230] leading-relaxed">
                <p className="font-medium">{selectedEntry.sourceSummary}</p>
                {selectedEntry.calculationDetailsRaw &&
                  typeof selectedEntry.calculationDetailsRaw === 'object' &&
                  Object.keys(selectedEntry.calculationDetailsRaw).length > 0 && (
                    <pre
                      dir="ltr"
                      className="text-[11px] font-numeric text-[#64748B] overflow-x-auto whitespace-pre-wrap pt-1"
                    >
                      {JSON.stringify(selectedEntry.calculationDetailsRaw, null, 2)}
                    </pre>
                  )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
