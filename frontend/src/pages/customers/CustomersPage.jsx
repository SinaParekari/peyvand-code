import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserPlus, Eye, Edit3, Loader2, RefreshCw } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import DataTable from '../../components/tables/DataTable.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { SearchInput } from '../../components/forms/FormControls.jsx';
import CustomerFormModal from '../../components/customers/CustomerFormModal.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { customerApiService } from '../../services/customerApiService.js';
import { formatPhone } from '../../utils/formatters.js';

const PAGE_SIZE = 10;

export default function CustomersPage() {
  const navigate = useNavigate();
  const { addCustomer, updateCustomer } = useMemberApp();
  const { showToast } = useToast();

  const [items, setItems] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [loadingEditId, setLoadingEditId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const offset = (page - 1) * PAGE_SIZE;
      const result = await customerApiService.listCustomers({
        search: debouncedSearch,
        limit: PAGE_SIZE,
        offset,
      });

      if (!result.ok) {
        setErrorMessage(result.message || 'خطا در دریافت فهرست مشتریان.');
        setItems([]);
        setTotalCount(0);
        return;
      }

      setItems(result.results);
      setTotalCount(result.count);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, page]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const handleOpenEdit = async (row) => {
    setLoadingEditId(row.id);
    try {
      const result = await customerApiService.getCustomerDetail(row.id);
      if (!result.ok) {
        showToast({
          title: 'خطا در دریافت اطلاعات مشتری',
          description: result.message,
          type: 'error',
        });
        return;
      }
      setEditingCustomer(result.customer);
      setModalOpen(true);
    } finally {
      setLoadingEditId(null);
    }
  };

  const handleSubmitCustomer = async (values) => {
    if (editingCustomer) {
      const result = await updateCustomer(editingCustomer.id, values);
      if (!result.ok) {
        return result;
      }
      showToast({
        title: 'اطلاعات مشتری به‌روزرسانی شد',
        description: `تغییرات مربوط به ${values.fullName} ذخیره گردید.`,
        type: 'success',
      });
    } else {
      const result = await addCustomer(values);
      if (!result.ok) {
        return result;
      }
      showToast({
        title: 'مشتری جدید ثبت شد',
        description: `${values.fullName} به فهرست مشتریان شما اضافه شد.`,
        type: 'success',
      });
      if (page !== 1) {
        setPage(1);
        setModalOpen(false);
        setEditingCustomer(null);
        return result;
      }
    }

    setModalOpen(false);
    setEditingCustomer(null);
    await loadCustomers();
    return { ok: true };
  };

  const columns = [
    {
      key: 'fullName',
      label: 'نام مشتری',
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
      render: (row) => <span className="font-numeric text-xs text-[#64748B]">{row.createdAt}</span>,
    },
    {
      key: 'orderCount',
      label: 'تعداد سفارش‌ها',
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
            className="h-8 px-3 rounded-lg border border-[#E3E8F0] bg-white hover:bg-[#3867E8]/[0.06] hover:border-[#3867E8]/35 text-xs font-semibold text-[#152238] inline-flex items-center gap-1 transition-all"
          >
            <Eye className="w-3.5 h-3.5 text-[#3867E8]" />
            <span>جزئیات</span>
          </button>
          <button
            type="button"
            disabled={loadingEditId === row.id}
            onClick={() => handleOpenEdit(row)}
            aria-label={`ویرایش ${row.fullName}`}
            className="h-8 px-3 rounded-lg border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] hover:border-[#CBD5E1] disabled:opacity-60 text-xs font-semibold text-[#152238] inline-flex items-center gap-1 transition-all"
          >
            {loadingEditId === row.id ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#64748B]" />
            ) : (
              <Edit3 className="w-3.5 h-3.5 text-[#64748B]" />
            )}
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
            className="h-10.5 px-5 rounded-xl bg-gradient-to-l from-[#3867E8] to-[#2c55cc] hover:from-[#2f5cd9] hover:to-[#244ab8] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-[0_6px_16px_-6px_rgba(56,103,232,0.65)] hover:-translate-y-0.5 transition-all whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>افزودن مشتری جدید</span>
          </button>
        }
      />

      {/* Filter Bar */}
      <div className="surface-card p-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="جستجو بر اساس نام مشتری یا شماره موبایل..."
          ariaLabel="جستجوی مشتریان"
          className="w-full sm:w-80"
        />
        <p className="text-xs text-[#64748B]">
          مجموع مشتریان یافت‌شده:{' '}
          <span className="font-numeric font-semibold text-[#182230]">{totalCount}</span> نفر
        </p>
      </div>

      {errorMessage && !loading ? (
        <div className="space-y-3">
          <AuthAlert
            variant="error"
            title="خطا در دریافت مشتریان"
            message={errorMessage}
          />
          <button
            type="button"
            onClick={loadCustomers}
            className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={items}
          loading={loading}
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
            currentPage: Math.min(page, totalPages),
            totalPages,
            totalItems: totalCount,
            pageSize: PAGE_SIZE,
            onPageChange: setPage,
          }}
        />
      )}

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
