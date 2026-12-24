import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  UserPlus,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Copy,
  Info,
  AlertTriangle,
  MapPin,
  Phone,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import { SearchInput } from '../../components/forms/FormControls.jsx';
import { EmptyState, LoadingState } from '../../components/common/FeedbackStates.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { MoneyDisplay, PaymentMethodCard } from '../../components/common/MoneyDisplay.jsx';
import CustomerFormModal from '../../components/customers/CustomerFormModal.jsx';
import {
  OrderStepper,
  ProductSelector,
  OrderSummary,
} from '../../components/orders/OrderWizardComponents.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { customerApiService } from '../../services/customerApiService.js';
import { productApiService } from '../../services/productApiService.js';
import {
  calculateOrderTotals,
  canMemberPayWithWallet,
  getProfitSettlementForPaymentMethod,
  PAYMENT_METHODS,
} from '../../utils/orderMath.js';
import { formatPhone } from '../../utils/formatters.js';

const WIZARD_STEPS = [
  { id: 'customer', title: 'انتخاب مشتری', caption: 'انتخاب یا ثبت مشتری' },
  { id: 'products', title: 'انتخاب محصولات', caption: 'افزودن کالا و تعداد' },
  { id: 'review', title: 'بررسی سفارش', caption: 'تفکیک مبالغ و سود' },
  { id: 'payment', title: 'روش پرداخت', caption: 'کیف پول یا لینک مشتری' },
  { id: 'confirm', title: 'تایید نهایی', caption: 'ثبت و پیگیری سفارش' },
];

export default function CreateOrderPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { customers, wallet, addCustomer, createOrder } = useMemberApp();
  const { showToast } = useToast();

  const preselectedId = searchParams.get('customerId');
  const [step, setStep] = useState(1);
  const [selectedCustomerId, setSelectedCustomerId] = useState(
    preselectedId && customers.some((c) => c.id === preselectedId) ? preselectedId : ''
  );
  const [selectedCustomerDetail, setSelectedCustomerDetail] = useState(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [newCustomerModalOpen, setNewCustomerModalOpen] = useState(false);

  const [productSearch, setProductSearch] = useState('');
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [cartItems, setCartItems] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHODS.PUBLIC_MOCK_LINK);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedOrder, setSubmittedOrder] = useState(null);

  const loadProducts = useCallback(async () => {
    setProductsLoading(true);
    setProductsError('');
    try {
      const result = await productApiService.listAllProducts();
      if (!result.ok) {
        setProductsError(result.message || 'خطا در دریافت فهرست محصولات.');
        setProducts([]);
        return;
      }
      setProducts(result.results);
    } finally {
      setProductsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (preselectedId && !selectedCustomerId && customers.some((c) => c.id === preselectedId)) {
      setSelectedCustomerId(preselectedId);
    }
  }, [preselectedId, selectedCustomerId, customers]);

  useEffect(() => {
    let active = true;
    if (!selectedCustomerId) {
      setSelectedCustomerDetail(null);
      return () => {
        active = false;
      };
    }

    customerApiService.getCustomerDetail(selectedCustomerId).then((res) => {
      if (!active) return;
      if (res.ok && res.customer) {
        setSelectedCustomerDetail(res.customer);
      }
    });

    return () => {
      active = false;
    };
  }, [selectedCustomerId]);

  const selectedCustomer = useMemo(() => {
    if (selectedCustomerDetail && selectedCustomerDetail.id === selectedCustomerId) {
      return selectedCustomerDetail;
    }
    return customers.find((c) => c.id === selectedCustomerId) || null;
  }, [customers, selectedCustomerDetail, selectedCustomerId]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.city || '').toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const totals = useMemo(() => calculateOrderTotals(cartItems), [cartItems]);
  const settlementInfo = useMemo(
    () => getProfitSettlementForPaymentMethod(paymentMethod),
    [paymentMethod]
  );
  const walletAvailable = Number(wallet.availableBalance ?? wallet.balance ?? 0);
  const walletSufficient = canMemberPayWithWallet(totals.totalMemberPrice, walletAvailable);

  const handleAddProduct = (product) => {
    setCartItems((prev) => {
      const existing = prev.find((i) => i.id === product.id);
      if (existing) {
        return prev.map((i) => (i.id === product.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const handleUpdateQty = (productId, newQty) => {
    if (newQty <= 0) {
      setCartItems((prev) => prev.filter((i) => i.id !== productId));
      return;
    }
    setCartItems((prev) =>
      prev.map((i) => (i.id === productId ? { ...i, quantity: newQty } : i))
    );
  };

  const handleRemoveProduct = (productId) => {
    setCartItems((prev) => prev.filter((i) => i.id !== productId));
  };

  const handleAddInlineCustomer = async (formValues) => {
    const result = await addCustomer(formValues);
    if (!result.ok) {
      return result;
    }
    if (result.customer?.id) {
      setSelectedCustomerId(result.customer.id);
    }
    setNewCustomerModalOpen(false);
    showToast({
      title: 'مشتری جدید ثبت و انتخاب شد',
      description: `${formValues.fullName} برای این سفارش انتخاب گردید.`,
      type: 'success',
    });
    return { ok: true };
  };

  const canGoNext = () => {
    if (step === 1) return Boolean(selectedCustomer);
    if (step === 2) return cartItems.length > 0;
    return true;
  };

  const handleConfirmOrder = async () => {
    if (!selectedCustomer || cartItems.length === 0) return;

    setSubmitError('');
    setSubmittingOrder(true);
    try {
      const result = await createOrder({
        customer: selectedCustomer,
        items: cartItems,
        paymentMethod,
      });

      if (!result.ok) {
        setSubmitError(result.message || 'خطا در ثبت سفارش جدید.');
        showToast({
          title: 'ثبت سفارش انجام نشد',
          description: result.message,
          type: 'error',
        });
        return;
      }

      setSubmittedOrder(result.order);
      const paidWithWallet = result.order?.status === 'PAID';
      showToast({
        title: paidWithWallet
          ? 'سفارش ثبت و از کیف پول پرداخت شد'
          : 'سفارش با موفقیت ثبت شد',
        description: paidWithWallet
          ? `شماره سفارش ${result.order?.orderNumber} ثبت شد، قیمت عضو از کیف پول کسر گردید و وضعیت سفارش «پرداخت‌شده» است.`
          : `شماره سفارش ${result.order?.orderNumber} ایجاد شد و در وضعیت انتظار تایید پرداخت قرار گرفت.`,
        type: 'success',
      });
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCopyLink = async (link) => {
    try {
      await navigator.clipboard.writeText(link);
      showToast({ title: 'لینک پرداخت کپی شد', type: 'success' });
    } catch {
      showToast({ title: 'کپی خودکار ممکن نشد', description: link, type: 'info' });
    }
  };

  // Post-confirmation result state
  if (submittedOrder) {
    const isLink = submittedOrder.paymentMethod === PAYMENT_METHODS.PUBLIC_MOCK_LINK;
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-white border border-[#E3E8F0] rounded-xl p-6 sm:p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-xl bg-[#159B76]/12 text-[#159B76] flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#182230]">
            سفارش {submittedOrder.orderNumber} با موفقیت ثبت شد
          </h1>
          <p className="mt-2 text-sm text-[#64748B] max-w-lg mx-auto leading-relaxed">
            {isLink
              ? 'سفارش در وضعیت «در انتظار پرداخت مشتری» ایجاد شد. لینک پرداخت زیر را برای مشتری ارسال کنید تا پرداخت مبلغ خرده‌فروشی مستقیماً به شرکت انجام شود.'
              : submittedOrder.status === 'PAID'
                ? 'مبلغ قیمت عضو با موفقیت از موجودی کیف پول شما کسر شد و سفارش در وضعیت «پرداخت‌شده» قرار گرفت.'
                : 'سفارش شما با روش پرداخت از کیف پول ثبت شد و در انتظار تایید پرداخت قرار دارد.'}
          </p>

          {isLink && submittedOrder.paymentLink && (
            <div className="mt-5 p-4 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] text-start">
              <span className="text-xs font-semibold text-[#64748B] block mb-2">
                لینک پرداخت عمومی مشتری (شبیه‌سازی فرانت‌اند)
              </span>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <code
                  dir="ltr"
                  className="flex-1 px-3 py-2 rounded-lg bg-white border border-[#E3E8F0] text-xs font-numeric text-[#182230] truncate"
                >
                  {submittedOrder.paymentLink}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopyLink(submittedOrder.paymentLink)}
                  className="h-9 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>کپی لینک پرداخت</span>
                </button>
              </div>
            </div>
          )}

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-start bg-[#F5F7FB] border border-[#E3E8F0] rounded-xl p-4">
            <div>
              <span className="text-xs text-[#64748B] block">مشتری</span>
              <span className="text-sm font-semibold text-[#182230]">{submittedOrder.customerName}</span>
            </div>
            <div>
              <span className="text-xs text-[#64748B] block">مبلغ خرده‌فروشی (مشتری)</span>
              <MoneyDisplay amount={submittedOrder.totalRetailPrice} size="sm" />
            </div>
            <div>
              <span className="text-xs text-[#64748B] block">مبلغ عضو (سهم شرکت)</span>
              <MoneyDisplay amount={submittedOrder.totalMemberPrice} size="sm" tone="royal" />
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={`/orders/${submittedOrder.id}`}
              className="h-10 px-5 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center"
            >
              مشاهده جزئیات سفارش
            </Link>
            <Link
              to="/orders"
              className="h-10 px-5 rounded-lg bg-white border border-[#E3E8F0] text-[#152238] hover:bg-[#F5F7FB] text-sm font-medium inline-flex items-center"
            >
              بازگشت به فهرست سفارش‌ها
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="ثبت سفارش جدید"
        subtitle="ویزارد ۵ مرحله‌ای ثبت سفارش به نمایندگی از مشتری. ارسال و تامین کالا توسط شرکت پیوند انجام می‌شود."
        actions={
          <button
            type="button"
            onClick={() => navigate('/orders')}
            className="h-9 px-3.5 rounded-lg bg-white border border-[#E3E8F0] text-xs font-medium text-[#182230] hover:bg-[#F5F7FB]"
          >
            انصراف و بازگشت
          </button>
        }
      />

      <OrderStepper steps={WIZARD_STEPS} currentStep={step} onStepClick={setStep} />

      {/* STEP 1: SELECT CUSTOMER */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-[#E3E8F0] rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <SearchInput
                value={customerSearch}
                onChange={setCustomerSearch}
                placeholder="جستجوی مشتری با نام، موبایل یا شهر..."
                ariaLabel="جستجوی مشتری در مرحله اول سفارش"
                className="flex-1"
              />
              <button
                type="button"
                onClick={() => setNewCustomerModalOpen(true)}
                className="h-10 px-4 rounded-lg bg-[#152238] hover:bg-[#1e3152] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                <span>افزودن مشتری جدید</span>
              </button>
            </div>

            <div className="divide-y divide-[#E3E8F0] border border-[#E3E8F0] rounded-xl overflow-hidden max-h-[420px] overflow-y-auto">
              {filteredCustomers.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#64748B]">
                  مشتری مطابق جستجو یافت نشد. می‌توانید مشتری جدید ثبت کنید.
                </div>
              ) : (
                filteredCustomers.map((cus) => {
                  const isSelected = cus.id === selectedCustomerId;
                  return (
                    <button
                      key={cus.id}
                      type="button"
                      onClick={() => setSelectedCustomerId(cus.id)}
                      className={`w-full text-start p-4 flex items-start justify-between gap-4 transition-colors ${
                        isSelected ? 'bg-[#3867E8]/[0.06]' : 'bg-white hover:bg-[#F5F7FB]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#182230]">
                            {cus.fullName}
                          </span>
                          <span className="text-xs text-[#64748B] font-numeric" dir="ltr">
                            {formatPhone(cus.phone)}
                          </span>
                        </div>
                        <p className="text-xs text-[#64748B] mt-1 truncate">{cus.address}</p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-md text-xs font-medium shrink-0 ${
                          isSelected
                            ? 'bg-[#3867E8] text-white'
                            : 'bg-[#F5F7FB] text-[#64748B] border border-[#E3E8F0]'
                        }`}
                      >
                        {isSelected ? 'انتخاب‌شده' : 'انتخاب'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-4">
            <div className="bg-white border border-[#E3E8F0] rounded-xl p-5">
              <h2 className="text-sm font-semibold text-[#182230] pb-3 border-b border-[#E3E8F0]">
                اطلاعات مشتری انتخاب‌شده
              </h2>
              {selectedCustomer ? (
                <div className="mt-4 space-y-3 text-sm">
                  <p className="font-bold text-[#182230] text-base">{selectedCustomer.fullName}</p>
                  <p className="text-xs text-[#64748B] flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-[#3867E8]" />
                    <span className="font-numeric" dir="ltr">
                      {formatPhone(selectedCustomer.phone)}
                    </span>
                  </p>
                  <p className="text-xs text-[#182230] flex items-start gap-2 leading-relaxed">
                    <MapPin className="w-3.5 h-3.5 text-[#19A995] shrink-0 mt-0.5" />
                    <span>{selectedCustomer.address}</span>
                  </p>
                </div>
              ) : (
                <p className="mt-4 text-xs text-[#64748B] leading-relaxed">
                  لطفاً یکی از مشتریان ثبت‌شده خود را انتخاب کنید یا بدون خروج از این صفحه، مشتری جدید اضافه نمایید.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: SELECT PRODUCTS */}
      {step === 2 && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8 space-y-4">
            <div className="bg-white border border-[#E3E8F0] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <SearchInput
                value={productSearch}
                onChange={setProductSearch}
                placeholder="جستجوی نام محصول، کد کالا (SKU) یا توضیحات..."
                ariaLabel="جستجوی محصولات"
                className="flex-1"
              />
              <span className="text-xs text-[#64748B] whitespace-nowrap">
                <span className="font-numeric font-semibold text-[#182230]">
                  {filteredProducts.length}
                </span>{' '}
                محصول فعال
              </span>
            </div>

            {productsLoading ? (
              <LoadingState rows={4} />
            ) : productsError ? (
              <div className="space-y-3">
                <AuthAlert
                  variant="error"
                  title="خطا در دریافت محصولات"
                  message={productsError}
                />
                <button
                  type="button"
                  onClick={loadProducts}
                  className="h-9 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-xs font-medium text-[#182230] inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>تلاش مجدد</span>
                </button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <EmptyState
                title="محصولی یافت نشد"
                description={
                  products.length === 0
                    ? 'در حال حاضر محصول فعالی در سامانه ثبت نشده است.'
                    : 'عبارت جستجو را تغییر دهید.'
                }
              />
            ) : (
              <ProductSelector
                products={filteredProducts}
                cartItems={cartItems}
                onAdd={handleAddProduct}
                onUpdateQuantity={handleUpdateQty}
              />
            )}
          </div>

          <div className="xl:col-span-4 xl:sticky xl:top-20">
            <OrderSummary
              items={cartItems}
              onUpdateQuantity={handleUpdateQty}
              onRemove={handleRemoveProduct}
            />
          </div>
        </div>
      )}

      {/* STEP 3: REVIEW ORDER */}
      {step === 3 && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E3E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E3E8F0]">
              <h2 className="text-sm font-semibold text-[#182230]">اقلام انتخاب‌شده و تفکیک مالی</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="bg-[#F5F7FB] border-b border-[#E3E8F0] text-xs text-[#64748B]">
                    <th className="px-4 py-3 text-start font-semibold">محصول</th>
                    <th className="px-4 py-3 text-start font-semibold">تعداد</th>
                    <th className="px-4 py-3 text-start font-semibold">قیمت خرده‌فروشی (واحد)</th>
                    <th className="px-4 py-3 text-start font-semibold">قیمت عضو (واحد)</th>
                    <th className="px-4 py-3 text-start font-semibold">حجم BV</th>
                    <th className="px-4 py-3 text-end font-semibold">جمع خرده‌فروشی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E8F0] text-sm">
                  {cartItems.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3.5 font-medium text-[#182230]">{item.name}</td>
                      <td className="px-4 py-3.5 font-numeric">{item.quantity}</td>
                      <td className="px-4 py-3.5">
                        <MoneyDisplay amount={item.retailPrice} size="sm" />
                      </td>
                      <td className="px-4 py-3.5">
                        <MoneyDisplay amount={item.memberPrice} size="sm" tone="royal" />
                      </td>
                      <td className="px-4 py-3.5 font-numeric text-[#19A995] font-medium">
                        {item.bv * item.quantity} BV
                      </td>
                      <td className="px-4 py-3.5 text-end">
                        <MoneyDisplay amount={item.retailPrice * item.quantity} size="sm" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 space-y-2">
              <span className="text-xs font-semibold text-[#64748B]">مبلغ پرداختی مشتری (قیمت خرده‌فروشی)</span>
              <div>
                <MoneyDisplay amount={totals.totalRetailPrice} size="xl" />
              </div>
              <p className="text-xs text-[#64748B] leading-relaxed">
                این مبلغ کل هزینه‌ای است که مشتری برای خرید کالاها پرداخت می‌کند (به‌صورت مستقیم به شما یا از طریق لینک پرداخت شرکت).
              </p>
            </div>

            <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 space-y-2">
              <span className="text-xs font-semibold text-[#3867E8]">مبلغ پرداختی عضو به شرکت (قیمت عضو)</span>
              <div>
                <MoneyDisplay amount={totals.totalMemberPrice} size="xl" tone="royal" />
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                <span className="text-[#159B76] font-medium">
                  سود خرده‌فروشی تخمینی: <span className="font-numeric">{totals.estimatedRetailProfit.toLocaleString('en-US')}</span> تومان
                </span>
                <span className="text-[#64748B]">·</span>
                <span className="text-[#19A995] font-medium font-numeric">
                  حجم کل: {totals.totalBv} BV
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-4 rounded-xl bg-white border border-[#E3E8F0] text-xs text-[#64748B] leading-relaxed">
            <Info className="w-4 h-4 text-[#3867E8] shrink-0 mt-0.5" />
            <span>
              کلیه محاسبات نمایش‌داده‌شده در این مرحله جنبه راهنما دارد. محاسبه نهایی قیمت خرده‌فروشی، قیمت عضو، سود خرده‌فروشی و امتیاز BV به‌صورت قطعی توسط سرور Django انجام و اعتبارسنجی خواهد شد.
            </span>
          </div>
        </div>
      )}

      {/* STEP 4: SELECT PAYMENT METHOD */}
      {step === 4 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <PaymentMethodCard
              method={PAYMENT_METHODS.WALLET}
              title="گزینه الف: پرداخت از کیف پول عضو (WALLET)"
              subtitle="مناسب زمانی که مبلغ کامل خرده‌فروشی را قبلاً خارج از سامانه از مشتری دریافت کرده‌اید."
              selected={paymentMethod === PAYMENT_METHODS.WALLET}
              onSelect={setPaymentMethod}
              points={[
                `شما مبلغ کامل خرده‌فروشی (${totals.totalRetailPrice.toLocaleString('en-US')} تومان) را پیش‌تر خارج از سامانه از مشتری دریافت کرده‌اید.`,
                `شما صرفاً «قیمت عضو» (${totals.totalMemberPrice.toLocaleString('en-US')} تومان) را از موجودی کیف پول خود به شرکت پرداخت می‌کنید.`,
                'سود خرده‌فروشی شما پیش‌تر به‌صورت مستقیم خارج از سامانه تسویه شده است.',
                'سود خرده‌فروشی مجدداً به کیف پول شما واریز نخواهد شد.',
              ]}
              highlightNote={
                walletSufficient
                  ? `موجودی قابل استفاده کیف پول شما (${walletAvailable.toLocaleString('en-US')} تومان) برای پرداخت قیمت عضو کافی است.`
                  : `هشدار: موجودی قابل استفاده کیف پول شما (${walletAvailable.toLocaleString('en-US')} تومان) از مبلغ عضو (${totals.totalMemberPrice.toLocaleString('en-US')} تومان) کمتر است.`
              }
            />

            <PaymentMethodCard
              method={PAYMENT_METHODS.PUBLIC_MOCK_LINK}
              title="گزینه ب: لینک پرداخت عمومی مشتری (PUBLIC_MOCK_LINK)"
              subtitle="مناسب زمانی که مشتری مبلغ کامل سفارش را مستقیماً به درگاه شرکت پرداخت می‌کند."
              selected={paymentMethod === PAYMENT_METHODS.PUBLIC_MOCK_LINK}
              onSelect={setPaymentMethod}
              points={[
                `مشتری مبلغ کامل خرده‌فروشی (${totals.totalRetailPrice.toLocaleString('en-US')} تومان) را مستقیماً از طریق لینک اختصاصی به شرکت پرداخت می‌کند.`,
                'شرکت مبلغ پرداختی را دریافت کرده و فرآیند آماده‌سازی و ارسال کالا را انجام می‌دهد.',
                `سود خرده‌فروشی (${totals.estimatedRetailProfit.toLocaleString('en-US')} تومان) صرفاً پس از «تحویل موفق سفارش» به کیف پول شما واریز خواهد شد.`,
                'در این روش هیچ مبلغی از کیف پول شما کسر نمی‌شود.',
              ]}
              highlightNote="تسویه سود خرده‌فروشی در این روش به‌صورت خودکار پس از تایید تحویل مرسوله توسط سرور انجام می‌شود."
            />
          </div>

          {paymentMethod === PAYMENT_METHODS.WALLET && !walletSufficient && (
            <div className="p-4 rounded-xl bg-[#D9534F]/8 border border-[#D9534F]/25 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm text-[#B03430]">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>
                  برای ادامه با روش کیف پول، ابتدا کیف پول خود را شارژ کنید یا روش «لینک پرداخت عمومی مشتری» را انتخاب نمایید.
                </span>
              </div>
              <Link
                to="/wallet/top-up"
                className="h-9 px-4 rounded-lg bg-[#D9534F] text-white text-xs font-medium inline-flex items-center"
              >
                رفتن به شارژ کیف پول
              </Link>
            </div>
          )}
        </div>
      )}

      {/* STEP 5: CONFIRMATION */}
      {step === 5 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {step === 5 && submitError && (
            <div className="lg:col-span-12">
              <AuthAlert
                variant="error"
                title="خطا در ثبت سفارش"
                message={submitError}
              />
            </div>
          )}

          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#182230] pb-2.5 border-b border-[#E3E8F0]">
                مشخصات مشتری و ارسال
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-xs text-[#64748B] block">نام مشتری</span>
                  <span className="font-semibold text-[#182230]">{selectedCustomer?.fullName}</span>
                </div>
                <div>
                  <span className="text-xs text-[#64748B] block">شماره تماس</span>
                  <span className="font-numeric text-[#182230]" dir="ltr">
                    {formatPhone(selectedCustomer?.phone)}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-xs text-[#64748B] block">نشانی تحویل</span>
                  <span className="text-[#182230]">{selectedCustomer?.address}</span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#E3E8F0] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#182230] pb-2.5 border-b border-[#E3E8F0]">
                روش پرداخت و تسویه سود خرده‌فروشی
              </h2>
              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#64748B]">روش پرداخت انتخاب‌شده</span>
                  <span className="font-semibold text-[#182230]">
                    {paymentMethod === PAYMENT_METHODS.WALLET
                      ? 'کیف پول عضو (WALLET)'
                      : 'لینک پرداخت عمومی مشتری (PUBLIC_MOCK_LINK)'}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[#64748B] shrink-0">نحوه تسویه سود خرده‌فروشی</span>
                  <span className="font-medium text-[#159B76] text-end">{settlementInfo.label}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <OrderSummary items={cartItems} compact />
          </div>
        </div>
      )}

      {/* Wizard Footer Navigation */}
      <div className="bg-white border border-[#E3E8F0] rounded-xl p-4 flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          className="h-10 px-4 rounded-lg bg-white border border-[#E3E8F0] text-[#152238] hover:bg-[#F5F7FB] disabled:opacity-45 disabled:cursor-not-allowed text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
        >
          <ArrowRight className="w-4 h-4" />
          <span>مرحله قبل</span>
        </button>

        <span className="text-xs text-[#64748B] font-numeric">
          مرحله {step} از {WIZARD_STEPS.length}
        </span>

        {step < WIZARD_STEPS.length ? (
          <button
            type="button"
            disabled={!canGoNext()}
            onClick={() => setStep((s) => Math.min(WIZARD_STEPS.length, s + 1))}
            className="h-10 px-5 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <span>مرحله بعد</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={submittingOrder}
            onClick={handleConfirmOrder}
            className="h-10 px-6 rounded-lg bg-[#159B76] hover:bg-[#118262] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            {submittingOrder ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>{submittingOrder ? 'در حال ثبت سفارش...' : 'تایید و ثبت نهایی سفارش'}</span>
          </button>
        )}
      </div>

      <CustomerFormModal
        open={newCustomerModalOpen}
        onClose={() => setNewCustomerModalOpen(false)}
        onSubmit={handleAddInlineCustomer}
      />
    </div>
  );
}
