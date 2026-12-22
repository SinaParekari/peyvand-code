import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { MoneyDisplay, WalletBalanceCard } from '../../components/common/MoneyDisplay.jsx';
import { FormSelect, SearchInput, DateRangeFilter } from '../../components/forms/FormControls.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';

const PAGE_SIZE = 7;

const SOURCE_LABELS = {
  COMMISSION: 'واریز پورسانت دوره',
  RETAIL_PROFIT: 'سود خرده‌فروشی سفارش',
  WALLET_TOP_UP: 'شارژ کیف پول',
  ORDER_PAYMENT: 'پرداخت سفارش از کیف پول',
  ORDER_REFUND: 'بازگشت وجه سفارش',
  PAYOUT: 'تسویه برداشت وجه',
  PAYOUT_REFUND: 'بازگشت وجه برداشت ناموفق',
  ADJUSTMENT: 'تعدیل موجودی',
};

export default function WalletPage() {
  const navigate = useNavigate();
  const {
    wallet,
    walletError,
    fetchWallet,
    transactions,
    transactionsLoading,
    transactionsError,
    fetchTransactions,
  } = useMemberApp();

  const [typeFilter, setTypeFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [monthFilter, setMonthFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    fetchWallet();
    fetchTransactions();
  }, [fetchWallet, fetchTransactions]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
      if (sourceFilter !== 'ALL' && tx.sourceType !== sourceFilter) return false;
      if (
        monthFilter &&
        !tx.createdAt.startsWith(monthFilter) &&
        !(tx.createdAtRaw || '').startsWith(monthFilter)
      ) {
        return false;
      }
      if (q) {
        return (
          tx.id.toLowerCase().includes(q) ||
          (tx.description || '').toLowerCase().includes(q) ||
          String(tx.sourceId || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, typeFilter, sourceFilter, monthFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedData = filteredTransactions.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const columns = [
    {
      key: 'id',
      label: 'شناسه',
      render: (row) => (
        <span className="font-numeric text-xs font-medium text-[#152238]" dir="ltr">
          #{row.id}
        </span>
      ),
    },
    {
      key: 'type',
      label: 'نوع تراکنش',
      render: (row) => <StatusBadge status={row.type} />,
    },
    {
      key: 'amount',
      label: 'مبلغ',
      render: (row) => (
        <MoneyDisplay
          amount={row.type === 'CREDIT' ? row.amount : -row.amount}
          showSign
          size="sm"
          tone={row.type === 'CREDIT' ? 'success' : 'danger'}
        />
      ),
    },
    {
      key: 'balanceAfter',
      label: 'موجودی پس از تراکنش',
      render: (row) => <MoneyDisplay amount={row.balanceAfter} size="sm" />,
    },
    {
      key: 'sourceType',
      label: 'نوع منبع',
      render: (row) => (
        <span className="text-xs font-medium text-[#182230]">
          {SOURCE_LABELS[row.sourceType] || row.sourceType}
        </span>
      ),
    },
    {
      key: 'description',
      label: 'شرح تراکنش',
      render: (row) => (
        <span className="text-xs text-[#64748B] max-w-xs block truncate" title={row.description}>
          {row.description || '—'}
        </span>
      ),
    },
    {
      key: 'createdAt',
      label: 'تاریخ ثبت',
      render: (row) => <span className="font-numeric text-xs text-[#64748B]">{row.createdAt}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="کیف پول من"
        subtitle="موجودی واقعی ثبت‌شده در کیف پول عضو و دفتر کل تاریخچه تراکنش‌های مالی."
      />

      {walletError && (
        <div className="space-y-2">
          <AuthAlert
            variant="error"
            title="خطا در دریافت اطلاعات کیف پول"
            message={walletError}
          />
          <button
            type="button"
            onClick={fetchWallet}
            className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      )}

      <WalletBalanceCard
        balance={wallet.balance}
        pendingPayoutAmount={wallet.reservedBalance}
        onTopUp={() => navigate('/wallet/top-up')}
        onRequestPayout={() => navigate('/payouts')}
      />

      {/* Available vs Reserved Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card surface-card-interactive p-4.5 border-t-[3px] border-t-[#152238]">
          <span className="text-xs font-medium text-[#64748B] block">موجودی کل</span>
          <div className="mt-2">
            <MoneyDisplay amount={wallet.balance} size="md" />
          </div>
        </div>
        <div className="surface-card surface-card-interactive p-4.5 border-t-[3px] border-t-[#E6A23C]">
          <span className="text-xs font-medium text-[#64748B] block">مبلغ رزروشده (برداشت‌های در انتظار)</span>
          <div className="mt-2">
            <MoneyDisplay amount={wallet.reservedBalance} size="md" tone="warning" />
          </div>
        </div>
        <div className="surface-card surface-card-interactive p-4.5 border-t-[3px] border-t-[#159B76]">
          <span className="text-xs font-medium text-[#64748B] block">موجودی قابل استفاده / برداشت</span>
          <div className="mt-2">
            <MoneyDisplay amount={wallet.availableBalance} size="md" tone="success" />
          </div>
        </div>
      </div>

      {/* Immutable Ledger Notice */}
      <div className="bg-[#159B76]/[0.06] border border-[#159B76]/20 rounded-2xl p-4 flex items-start gap-2.5 text-xs text-[#334155]">
        <ShieldCheck className="w-4 h-4 text-[#159B76] shrink-0 mt-0.5" />
        <span>
          تراکنش‌های کیف پول اسناد مالی تغییرناپذیر هستند؛ امکان ویرایش یا حذف رکوردهای تاریخی وجود ندارد و تمام تغییرات صرفاً از طریق ثبت تراکنش جدید در سرور انجام می‌شود.
        </span>
      </div>

      {/* Filters */}
      <div className="surface-card p-4.5 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'ALL', label: 'همه تراکنش‌ها' },
            { id: 'CREDIT', label: 'واریز (CREDIT)' },
            { id: 'DEBIT', label: 'برداشت (DEBIT)' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => {
                setTypeFilter(btn.id);
                setPage(1);
              }}
              className={`h-9 px-4 rounded-xl text-xs font-semibold transition-all ${
                typeFilter === btn.id
                  ? 'bg-[#3867E8] text-white shadow-[0_6px_14px_-6px_rgba(56,103,232,0.7)]'
                  : 'bg-[#F5F7FB] text-[#64748B] hover:text-[#152238] hover:bg-[#E9EEF7]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-[#E3E8F0] items-end">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="جستجو در شناسه یا شرح تراکنش..."
            ariaLabel="جستجوی تراکنش‌های کیف پول"
          />
          <FormSelect
            id="tx-source-filter"
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'همه منابع تراکنش' },
              { value: 'COMMISSION', label: 'واریز پورسانت دوره' },
              { value: 'RETAIL_PROFIT', label: 'سود خرده‌فروشی سفارش' },
              { value: 'WALLET_TOP_UP', label: 'شارژ کیف پول' },
              { value: 'ORDER_PAYMENT', label: 'پرداخت سفارش از کیف پول' },
              { value: 'ORDER_REFUND', label: 'بازگشت وجه سفارش' },
              { value: 'PAYOUT', label: 'تسویه برداشت وجه' },
              { value: 'PAYOUT_REFUND', label: 'بازگشت وجه برداشت ناموفق' },
              { value: 'ADJUSTMENT', label: 'تعدیل موجودی' },
            ]}
          />
          <DateRangeFilter
            fromDate={monthFilter}
            onFromChange={(v) => {
              setMonthFilter(v);
              setPage(1);
            }}
          />
        </div>
      </div>

      {transactionsError && !transactionsLoading ? (
        <div className="space-y-3">
          <AuthAlert
            variant="error"
            title="خطا در دریافت تراکنش‌های کیف پول"
            message={transactionsError}
          />
          <button
            type="button"
            onClick={fetchTransactions}
            className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={pagedData}
          loading={transactionsLoading}
          emptyTitle="تراکنشی با این فیلتر یافت نشد"
          emptyDescription="فیلتر نوع تراکنش، منبع یا دوره زمانی را تغییر دهید."
          pagination={{
            currentPage: safePage,
            totalPages,
            totalItems: filteredTransactions.length,
            pageSize: PAGE_SIZE,
            onPageChange: setPage,
          }}
        />
      )}
    </div>
  );
}
