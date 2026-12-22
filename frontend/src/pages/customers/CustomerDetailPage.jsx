import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Edit3,
  Hash,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/common/MoneyDisplay.jsx';
import { EmptyState, LoadingState } from '../../components/common/FeedbackStates.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { Pagination } from '../../components/tables/DataTable.jsx';
import CustomerFormModal from '../../components/customers/CustomerFormModal.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { customerApiService } from '../../services/customerApiService.js';
import { formatPhone } from '../../utils/formatters.js';

const ORDERS_PAGE_SIZE = 10;

export default function CustomerDetailPage() {
  const { customerId } = useParams();
  const navigate = useNavigate();
  const { updateCustomer } = useMemberApp();
  const { showToast } = useToast();

  const [customer, setCustomer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [customerOrders, setCustomerOrders] = useState([]);
  const [ordersCount, setOrdersCount] = useState(0);
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState('');

  const [editModalOpen, setEditModalOpen] = useState(false);

  const loadCustomer = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setErrorMessage('');
    try {
      const result = await customerApiService.getCustomerDetail(customerId);
      if (!result.ok) {
        if (result.status === 404) {
          setNotFound(true);
        } else {
          setErrorMessage(result.message || 'خطا در دریافت اطلاعات مشتری.');
        }
        setCustomer(null);
        return;
      }
      setCustomer(result.customer);
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  const loadCustomerOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError('');
    try {
      const offset = (ordersPage - 1) * ORDERS_PAGE_SIZE;
      const result = await customerApiService.getCustomerOrders(customerId, {
        limit: ORDERS_PAGE_SIZE,
        offset,
      });
      if (!result.ok) {
        setOrdersError(result.message || 'خطا در دریافت تاریخچه سفارش‌های مشتری.');
        setCustomerOrders([]);
        setOrdersCount(0);
        return;
      }
      setCustomerOrders(result.results);
      setOrdersCount(result.count);
    } finally {
      setOrdersLoading(false);
    }
  }, [customerId, ordersPage]);

  useEffect(() => {
    setOrdersPage(1);
  }, [customerId]);

  useEffect(() => {
    loadCustomer();
  }, [loadCustomer]);

  useEffect(() => {
    loadCustomerOrders();
  }, [loadCustomerOrders]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <Link
            to="/customers"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#3867E8]"
          >
            <ArrowRight className="w-4 h-4" />
            <span>بازگشت به فهرست مشتریان</span>
          </Link>
        </div>
        <LoadingState rows={6} />
      </div>
    );
  }

  if (notFound) {
    return (
      <EmptyState
        title="مشتری مورد نظر یافت نشد"
        description="ممکن است شناسه مشتری نادرست باشد یا به حساب شما تعلق نداشته باشد."
        action={
          <Link
            to="/customers"
            className="h-9 px-4 rounded-lg bg-[#3867E8] text-white text-xs font-medium inline-flex items-center"
          >
            بازگشت به فهرست مشتریان
          </Link>
        }
      />
    );
  }

  if (errorMessage || !customer) {
    return (
      <div className="space-y-4">
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#3867E8]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به فهرست مشتریان</span>
        </Link>
        <AuthAlert
          variant="error"
          title="خطا در دریافت اطلاعات مشتری"
          message={errorMessage || 'اطلاعات مشتری در دسترس نیست.'}
        />
        <button
          type="button"
          onClick={loadCustomer}
          className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>تلاش مجدد</span>
        </button>
      </div>
    );
  }

  const totalOrderPages = Math.max(1, Math.ceil(ordersCount / ORDERS_PAGE_SIZE));

  const handleSaveEdit = async (values) => {
    const result = await updateCustomer(customer.id, values);
    if (!result.ok) {
      return result;
    }
    setEditModalOpen(false);
    await loadCustomer();
    showToast({
      title: 'پرونده مشتری به‌روزرسانی شد',
      description: `اطلاعات ${values.fullName} با موفقیت ذخیره شد.`,
      type: 'success',
    });
    return { ok: true };
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#3867E8]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به فهرست مشتریان</span>
        </Link>
      </div>

      <PageHeader
        title={customer.fullName}
        subtitle={`شناسه مشتری: ${customer.id} · ثبت‌شده در تاریخ ${customer.createdAt}`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setEditModalOpen(true)}
              className="h-10 px-4 rounded-lg bg-white border border-[#E3E8F0] text-[#152238] hover:bg-[#F5F7FB] text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Edit3 className="w-4 h-4 text-[#64748B]" />
              <span>ویرایش اطلاعات</span>
            </button>
            <button
              type="button"
              onClick={() => navigate(`/orders/create?customerId=${customer.id}`)}
              className="h-10 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>ثبت سفارش برای این مشتری</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Customer Contact Info */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#182230] pb-3 border-b border-[#E3E8F0]">
              اطلاعات تماس و تحویل
            </h2>

            <div className="space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[#3867E8] mt-0.5 shrink-0" />
                <div>
                  <span className="text-xs text-[#64748B] block">شماره موبایل</span>
                  <span className="font-numeric font-medium text-[#182230]" dir="ltr">
                    {formatPhone(customer.phone)}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#64748B] mt-0.5 shrink-0" />
                <div>
                  <span className="text-xs text-[#64748B] block">ایمیل</span>
                  <span className="font-numeric text-[#182230]" dir="ltr">
                    {customer.email || 'ثبت نشده'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Hash className="w-4 h-4 text-[#64748B] mt-0.5 shrink-0" />
                <div>
                  <span className="text-xs text-[#64748B] block">کد پستی</span>
                  <span className="font-numeric font-medium text-[#182230]" dir="ltr">
                    {customer.postalCode || '—'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#19A995] mt-0.5 shrink-0" />
                <div>
                  <span className="text-xs text-[#64748B] block">نشانی تحویل ({customer.city || '—'})</span>
                  <p className="text-[#182230] leading-relaxed mt-0.5">{customer.address}</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-[#64748B] mt-0.5 shrink-0" />
                <div>
                  <span className="text-xs text-[#64748B] block">تاریخ ثبت در سامانه</span>
                  <span className="font-numeric text-[#182230]">{customer.createdAt}</span>
                </div>
              </div>
            </div>

            {customer.note && (
              <div className="pt-3 border-t border-[#E3E8F0]">
                <span className="text-xs font-medium text-[#64748B] block mb-1">یادداشت عضو</span>
                <p className="text-xs text-[#182230] leading-relaxed bg-[#F5F7FB] p-3 rounded-lg border border-[#E3E8F0]">
                  {customer.note}
                </p>
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 grid grid-cols-2 gap-4">
            <div>
              <span className="text-xs text-[#64748B] block">کل سفارش‌ها</span>
              <span className="mt-1 block text-xl font-bold font-numeric text-[#182230]">
                {customer.totalOrders}
              </span>
            </div>
            <div>
              <span className="text-xs text-[#64748B] block">ارزش خرید ثبت‌شده</span>
              <div className="mt-1">
                <MoneyDisplay amount={customer.totalPurchaseValue} size="md" tone="royal" />
              </div>
            </div>
          </div>
        </div>

        {/* Customer Order History */}
        <div className="lg:col-span-8">
          <div className="bg-white border border-[#E3E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E3E8F0] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#3867E8]" />
                <h2 className="text-sm font-semibold text-[#182230]">تاریخچه سفارش‌های مشتری</h2>
              </div>
              <span className="text-xs text-[#64748B] font-numeric">{ordersCount} سفارش</span>
            </div>

            {ordersLoading ? (
              <div className="p-4">
                <LoadingState rows={4} />
              </div>
            ) : ordersError ? (
              <div className="p-5 space-y-3">
                <AuthAlert
                  variant="error"
                  title="خطا در دریافت تاریخچه سفارش‌ها"
                  message={ordersError}
                />
                <button
                  type="button"
                  onClick={loadCustomerOrders}
                  className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>تلاش مجدد</span>
                </button>
              </div>
            ) : customerOrders.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-[#182230]">هنوز سفارشی برای این مشتری ثبت نشده است</p>
                <p className="text-xs text-[#64748B] mt-1">
                  می‌توانید همین حالا اولین سفارش را به نمایندگی از مشتری ثبت کنید.
                </p>
                <button
                  type="button"
                  onClick={() => navigate(`/orders/create?customerId=${customer.id}`)}
                  className="mt-4 h-9 px-4 rounded-lg bg-[#3867E8] text-white text-xs font-medium"
                >
                  ثبت سفارش جدید
                </button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-start border-collapse">
                    <thead>
                      <tr className="bg-[#F5F7FB] border-b border-[#E3E8F0] text-xs text-[#64748B]">
                        <th className="px-4 py-3 text-start font-semibold">شماره سفارش</th>
                        <th className="px-4 py-3 text-start font-semibold">تاریخ</th>
                        <th className="px-4 py-3 text-start font-semibold">مبلغ خرده‌فروشی</th>
                        <th className="px-4 py-3 text-start font-semibold">روش پرداخت</th>
                        <th className="px-4 py-3 text-start font-semibold">وضعیت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3E8F0] text-sm">
                      {customerOrders.map((ord) => (
                        <tr
                          key={ord.id}
                          onClick={() => navigate(`/orders/${ord.id}`)}
                          className="hover:bg-[#F5F7FB] cursor-pointer transition-colors"
                        >
                          <td className="px-4 py-3.5 text-start font-numeric font-medium text-[#3867E8] whitespace-nowrap">
                            <span dir="ltr" className="inline-block">
                              {ord.orderNumber}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-numeric text-xs text-[#64748B]">
                            {ord.createdAt}
                          </td>
                          <td className="px-4 py-3.5">
                            <MoneyDisplay amount={ord.totalRetailPrice} size="sm" />
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#64748B]">
                            {ord.paymentMethod === 'WALLET' ? 'کیف پول عضو' : 'لینک پرداخت عمومی'}
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge status={ord.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  currentPage={Math.min(ordersPage, totalOrderPages)}
                  totalPages={totalOrderPages}
                  totalItems={ordersCount}
                  pageSize={ORDERS_PAGE_SIZE}
                  onPageChange={setOrdersPage}
                />
              </>
            )}
          </div>
        </div>
      </div>

      <CustomerFormModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        initialCustomer={customer}
        onSubmit={handleSaveEdit}
      />
    </div>
  );
}
