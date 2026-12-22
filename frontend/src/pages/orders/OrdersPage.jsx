import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Eye, RefreshCw } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { SearchInput, DateRangeFilter } from '../../components/forms/FormControls.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';

const PAGE_SIZE = 7;

const ORDER_STATUS_FILTERS = [
  { id: 'ALL', label: 'همه وضعیت‌ها' },
  { id: 'PENDING', label: 'در انتظار پرداخت' },
  { id: 'PAID', label: 'پرداخت‌شده' },
  { id: 'PROCESSING', label: 'در حال آماده‌سازی' },
  { id: 'SHIPPED', label: 'ارسال‌شده' },
  { id: 'DELIVERED', label: 'تحویل‌شده' },
  { id: 'CANCELLED', label: 'لغوشده' },
  { id: 'FAILED', label: 'ناموفق' },
];

export default function OrdersPage() {
  const navigate = useNavigate();
  const { orders, ordersLoading, ordersError, fetchOrders } = useMemberApp();

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [sortField, setSortField] = useState('createdAtRaw');
  const [sortDirection, setSortDirection] = useState('desc');
  const [page, setPage] = useState(1);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = orders.filter((ord) => {
      if (statusFilter !== 'ALL' && ord.status !== statusFilter) return false;
      if (
        monthFilter &&
        !ord.createdAt.startsWith(monthFilter) &&
        !(ord.createdAtRaw || '').startsWith(monthFilter)
      ) {
        return false;
      }
      if (q) {
        return (
          (ord.orderNumber || '').toLowerCase().includes(q) ||
          ord.id.toLowerCase().includes(q) ||
          (ord.customerName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const av = sortField === 'createdAt' ? a.createdAtRaw : a[sortField];
      const bv = sortField === 'createdAt' ? b.createdAtRaw : b[sortField];
      if (av === bv) return 0;
      const cmp = av > bv ? 1 : -1;
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [orders, statusFilter, search, monthFilter, sortField, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedOrders = filteredOrders.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleSort = (field) => {
    const actualField = field === 'createdAt' ? 'createdAtRaw' : field;
    if (sortField === actualField) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(actualField);
      setSortDirection('desc');
    }
  };

  const columns = [
    {
      key: 'orderNumber',
      label: 'شماره سفارش',
      sortable: true,
      render: (row) => (
        <span className="font-numeric font-semibold text-[#3867E8]" dir="ltr">
          {row.orderNumber}
        </span>
      ),
    },
    {
      key: 'customerName',
      label: 'نام مشتری',
      sortable: true,
      render: (row) => <span className="font-medium text-[#182230]">{row.customerName}</span>,
    },
    {
      key: 'createdAt',
      label: 'تاریخ ثبت',
      sortable: true,
      render: (row) => <span className="font-numeric text-xs text-[#64748B]">{row.createdAt}</span>,
    },
    {
      key: 'totalRetailPrice',
      label: 'جمع خرده‌فروشی (مشتری)',
      sortable: true,
      render: (row) => <MoneyDisplay amount={row.totalRetailPrice} size="sm" />,
    },
    {
      key: 'totalMemberPrice',
      label: 'جمع قیمت عضو',
      sortable: true,
      render: (row) => <MoneyDisplay amount={row.totalMemberPrice} size="sm" tone="royal" />,
    },
    {
      key: 'paymentMethod',
      label: 'روش پرداخت',
      render: (row) => (
        <span className="text-xs text-[#64748B]">
          {row.paymentMethod === 'WALLET' ? 'کیف پول عضو' : 'لینک پرداخت عمومی'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'وضعیت سفارش',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'paymentStatus',
      label: 'وضعیت پرداخت',
      render: (row) => <StatusBadge status={row.paymentStatus} />,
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
            navigate(`/orders/${row.id}`);
          }}
          aria-label={`مشاهده سفارش ${row.orderNumber}`}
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
        title="سفارش‌های من"
        subtitle="فهرست کامل سفارش‌های ثبت‌شده توسط شما برای مشتریان همراه با وضعیت پرداخت و ارسال شرکت."
        actions={
          <Link
            to="/orders/create"
            className="h-10.5 px-5 rounded-xl bg-gradient-to-l from-[#3867E8] to-[#2c55cc] hover:from-[#2f5cd9] hover:to-[#244ab8] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-[0_6px_16px_-6px_rgba(56,103,232,0.65)] hover:-translate-y-0.5 transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>ثبت سفارش جدید</span>
          </Link>
        }
      />

      {/* Status Filter Bar */}
      <div className="surface-card p-4.5 space-y-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {ORDER_STATUS_FILTERS.map((f) => {
            const count =
              f.id === 'ALL'
                ? orders.length
                : orders.filter((o) => o.status === f.id).length;
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setStatusFilter(f.id);
                  setPage(1);
                }}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? 'bg-[#3867E8] text-white shadow-[0_6px_14px_-6px_rgba(56,103,232,0.7)]'
                    : 'bg-[#F5F7FB] text-[#64748B] hover:text-[#152238] hover:bg-[#E9EEF7]'
                }`}
              >
                {f.label} <span className="font-numeric opacity-85">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#E3E8F0]">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="جستجو با شماره سفارش یا نام مشتری..."
            ariaLabel="جستجوی سفارش‌ها"
            className="w-full sm:w-80"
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

      {ordersError && !ordersLoading ? (
        <div className="space-y-3">
          <AuthAlert
            variant="error"
            title="خطا در دریافت سفارش‌ها"
            message={ordersError}
          />
          <button
            type="button"
            onClick={fetchOrders}
            className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={pagedOrders}
          loading={ordersLoading}
          sortField={sortField === 'createdAtRaw' ? 'createdAt' : sortField}
          sortDirection={sortDirection}
          onSort={handleSort}
          onRowClick={(row) => navigate(`/orders/${row.id}`)}
          emptyTitle="سفارشی مطابق فیلتر انتخاب‌شده یافت نشد"
          emptyDescription="فیلتر وضعیت یا تاریخ را تغییر دهید یا سفارش جدیدی ثبت کنید."
          emptyAction={
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setSearch('');
                setMonthFilter('');
              }}
              className="h-9 px-4 rounded-lg bg-[#3867E8] text-white text-xs font-medium"
            >
              نمایش همه سفارش‌ها
            </button>
          }
          pagination={{
            currentPage: safePage,
            totalPages,
            totalItems: filteredOrders.length,
            pageSize: PAGE_SIZE,
            onPageChange: setPage,
          }}
        />
      )}
    </div>
  );
}
