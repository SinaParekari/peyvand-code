import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserPlus, Eye, Edit3 } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import { SearchInput } from '../../components/forms/FormControls.jsx';
import CustomerFormModal from '../../components/customers/CustomerFormModal.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatPhone } from '../../utils/formatters.js';

const PAGE_SIZE = 6;

export default function CustomersPage() {
  const navigate = useNavigate();
  const { customers, orders, addCustomer, updateCustomer } = useMemberApp();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState('createdAt');
  const [sortDirection, setSortDirection] = useState('desc');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);

  const enrichedCustomers = useMemo(() => {
    return customers.map((customer) => ({
      ...customer,
      orderCount: orders.filter((o) => o.customerId === customer.id).length,
    }));
  }, [customers, orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? enrichedCustomers.filter(
          (c) =>
            c.fullName.toLowerCase().includes(q) ||
            c.phone.includes(q) ||
            (c.city || '').toLowerCase().includes(q)
        )
      : enrichedCustomers;

    return [...list].sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];
      if (av === bv) return 0;
      const cmp = av > bv ? 1 : -1;
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [enrichedCustomers, search, sortField, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedData = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleSubmitCustomer = (values) => {
    if (editingCustomer) {
      updateCustomer(editingCustomer.id, values);
      showToast({
        title: 'اطلاعات مشتری به‌روزرسانی شد',
        description: `تغییرات مربوط به ${values.fullName} ذخیره گردید.`,
        type: 'success',
      });
    } else {
      addCustomer(values);
      setPage(1);
      showToast({
        title: 'مشتری جدید ثبت شد',
        description: `${values.fullName} به فهرست مشتریان شما اضافه شد.`,
        type: 'success',
      });
    }
    setModalOpen(false);
    setEditingCustomer(null);
  };

  const columns = [
    {
      key: 'fullName',
      label: 'نام مشتری',
      sortable: true,
      render: (row) => (
        <div>
          <p className="font-semibold text-[#182230]">{row.fullName}</p>
          <p className="text-xs text-[#64748B] mt-0.5">{row.city || '—'}</p>
        </div>
      ),
    },
    {
      key: 'phone',
      label: 'شماره تماس',
      render: (row) => (
        <span className="font-numeric text-[#182230]" dir="ltr">
          {formatPhone(row.phone)}
        </span>
      ),
    },
    {
      key: 'createdAt',
      label: 'تاریخ ثبت',
      sortable: true,
      render: (row) => <span className="font-numeric text-xs text-[#64748B]">{row.createdAt}</span>,
    },
    {
      key: 'orderCount',
      label: 'تعداد سفارش‌ها',
      sortable: true,
      render: (row) => (
        <span className="font-numeric font-semibold text-[#182230]">
          {row.orderCount} <span className="text-xs font-normal text-[#64748B]">سفارش</span>
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'عملیات',
      align: 'end',
      render: (row) => (
        <div
          className="inline-flex items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => navigate(`/customers/${row.id}`)}
            aria-label={`مشاهده پرونده ${row.fullName}`}
            className="h-8 px-2.5 rounded-md border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1"
          >
            <Eye className="w-3.5 h-3.5 text-[#3867E8]" />
            <span>جزئیات</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingCustomer(row);
              setModalOpen(true);
            }}
            aria-label={`ویرایش ${row.fullName}`}
            className="h-8 px-2.5 rounded-md border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#64748B]" />
            <span>ویرایش</span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="مدیریت مشتریان"
        subtitle="مشتریان ثبت‌شده تحت مدیریت حساب شما. مشتریان حساب کاربری مستقل ندارند و ثبت سفارش آن‌ها توسط شما انجام می‌شود."
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingCustomer(null);
              setModalOpen(true);
            }}
            className="h-10 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>افزودن مشتری جدید</span>
          </button>
        }
      />

      {/* Filter Bar */}
      <div className="bg-white border border-[#E3E8F0] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="جستجو بر اساس نام مشتری، شماره موبایل یا شهر..."
          ariaLabel="جستجوی مشتریان"
          className="w-full sm:w-80"
        />
        <p className="text-xs text-[#64748B]">
          مجموع مشتریان یافت‌شده:{' '}
          <span className="font-numeric font-semibold text-[#182230]">{filtered.length}</span> نفر
        </p>
      </div>

      <DataTable
        columns={columns}
        data={pagedData}
        sortField={sortField}
        sortDirection={sortDirection}
        onSort={handleSort}
        onRowClick={(row) => navigate(`/customers/${row.id}`)}
        emptyTitle="مشتری با این مشخصات یافت نشد"
        emptyDescription="عبارت جستجو را تغییر دهید یا مشتری جدیدی ثبت کنید."
        emptyAction={
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setEditingCustomer(null);
              setModalOpen(true);
            }}
            className="h-9 px-4 rounded-lg bg-[#3867E8] text-white text-xs font-medium"
          >
            افزودن مشتری جدید
          </button>
        }
        pagination={{
          currentPage: safePage,
          totalPages,
          totalItems: filtered.length,
          pageSize: PAGE_SIZE,
          onPageChange: setPage,
        }}
      />

      <CustomerFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingCustomer(null);
        }}
        initialCustomer={editingCustomer}
        onSubmit={handleSubmitCustomer}
      />
    </div>
  );
}
