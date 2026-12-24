import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  Lock,
  LogOut,
  Menu,
  Search,
  User,
  Wallet,
  Plus,
} from 'lucide-react';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import ThemeToggle from '../common/ThemeToggle.jsx';

const ROUTE_TITLES = [
  { pattern: /^\/$/, crumbs: [{ label: 'داشبورد', to: '/' }] },
  { pattern: /^\/orders\/create$/, crumbs: [{ label: 'سفارش‌ها', to: '/orders' }, { label: 'ثبت سفارش جدید' }] },
  { pattern: /^\/orders\/.+$/, crumbs: [{ label: 'سفارش‌ها', to: '/orders' }, { label: 'جزئیات سفارش' }] },
  { pattern: /^\/orders$/, crumbs: [{ label: 'سفارش‌ها', to: '/orders' }] },
  { pattern: /^\/customers\/.+$/, crumbs: [{ label: 'مشتریان', to: '/customers' }, { label: 'پرونده مشتری' }] },
  { pattern: /^\/customers$/, crumbs: [{ label: 'مشتریان', to: '/customers' }] },
  { pattern: /^\/network$/, crumbs: [{ label: 'شبکه من', to: '/network' }] },
  { pattern: /^\/referral$/, crumbs: [{ label: 'معرفی و دعوت', to: '/referral' }] },
  { pattern: /^\/commissions$/, crumbs: [{ label: 'پورسانت‌ها', to: '/commissions' }] },
  { pattern: /^\/rank$/, crumbs: [{ label: 'رتبه من', to: '/rank' }] },
  {
    pattern: /^\/wallet\/top-up\/.+\/pay$/,
    crumbs: [
      { label: 'کیف پول', to: '/wallet' },
      { label: 'شارژ کیف پول', to: '/wallet/top-up' },
      { label: 'انتقال به درگاه پرداخت' },
    ],
  },
  {
    pattern: /^\/wallet\/top-up\/.+$/,
    crumbs: [
      { label: 'کیف پول', to: '/wallet' },
      { label: 'شارژ کیف پول', to: '/wallet/top-up' },
      { label: 'جزئیات درخواست شارژ' },
    ],
  },
  { pattern: /^\/wallet\/top-up$/, crumbs: [{ label: 'کیف پول', to: '/wallet' }, { label: 'شارژ کیف پول' }] },
  { pattern: /^\/wallet$/, crumbs: [{ label: 'کیف پول', to: '/wallet' }] },
  { pattern: /^\/payouts$/, crumbs: [{ label: 'برداشت‌ها', to: '/payouts' }] },
  {
    pattern: /^\/profile\/change-password$/,
    crumbs: [
      { label: 'پروفایل عضو', to: '/profile' },
      { label: 'تغییر رمز عبور' },
    ],
  },
  { pattern: /^\/profile$/, crumbs: [{ label: 'پروفایل عضو', to: '/profile' }] },
];

export function Breadcrumbs({ items }) {
  return (
    <nav aria-label="مسیر صفحه" className="flex items-center gap-1.5 text-sm">
      <Link to="/" className="text-[#64748B] hover:text-[#3867E8] transition-colors whitespace-nowrap">
        پنل عضو
      </Link>
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <React.Fragment key={item.label}>
            <ChevronLeft className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
            {item.to && !isLast ? (
              <Link to={item.to} className="text-[#64748B] hover:text-[#3867E8] transition-colors whitespace-nowrap">
                {item.label}
              </Link>
            ) : (
              <span className="font-semibold text-[#182230] truncate">{item.label}</span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

export default function Topbar({ onOpenMobileMenu, onLogout }) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    profile,
    notifications,
    unreadNotificationsCount,
    notificationsLoading,
    fetchNotifications,
    markNotificationRead,
    customers,
    orders,
    markAllNotificationsRead,
  } = useMemberApp();

  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const crumbs = useMemo(() => {
    const match = ROUTE_TITLES.find((r) => r.pattern.test(location.pathname));
    return match ? match.crumbs : [{ label: 'صفحه یافت نشد' }];
  }, [location.pathname]);

  const unreadCount =
    typeof unreadNotificationsCount === 'number'
      ? unreadNotificationsCount
      : notifications.filter((n) => !n.read).length;

  const quickResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { orders: [], customers: [] };
    return {
      orders: orders
        .filter(
          (o) =>
            (o.orderNumber || '').toLowerCase().includes(q) ||
            o.id.toLowerCase().includes(q) ||
            (o.customerName || '').toLowerCase().includes(q)
        )
        .slice(0, 3),
      customers: customers
        .filter(
          (c) =>
            c.fullName.toLowerCase().includes(q) ||
            c.phone.includes(q)
        )
        .slice(0, 3),
    };
  }, [query, orders, customers]);

  const hasResults = quickResults.orders.length > 0 || quickResults.customers.length > 0;

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/85 backdrop-blur-md border-b border-[#E3E8F0]/80 shadow-[0_1px_12px_rgba(21,34,56,0.03)] px-4 sm:px-6 flex items-center justify-between gap-4">
      {/* Start: Mobile menu button + Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="باز کردن منوی ناوبری"
          className="lg:hidden w-9 h-9 rounded-xl border border-[#E3E8F0] bg-white flex items-center justify-center text-[#152238] hover:bg-[#F5F7FB] hover:border-[#CBD5E1] transition-colors shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <Breadcrumbs items={crumbs} />
        </div>
      </div>

      {/* End: Quick Search, Create Order, Notifications, Profile Dropdown */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Global Quick Search */}
        <div ref={searchRef} className="relative hidden md:block w-64 lg:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="search"
            value={query}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="جستجوی سفارش یا مشتری..."
            aria-label="جستجوی سریع در سفارش‌ها و مشتریان"
            className="w-full h-9.5 ps-9 pe-3 rounded-xl bg-[#F5F7FB]/90 border border-[#E3E8F0] text-xs text-[#182230] placeholder:text-[#7A8AA3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3867E8]/20 focus:border-[#3867E8] transition-all"
          />
          {searchOpen && query.trim() && (
            <div className="animate-dropdown-in absolute top-11 start-0 w-80 bg-white border border-[#E3E8F0] rounded-2xl shadow-[0_16px_40px_-10px_rgba(21,34,56,0.18)] p-2 z-50">
              {!hasResults ? (
                <p className="text-xs text-[#64748B] text-center py-4">نتیجه‌ای یافت نشد.</p>
              ) : (
                <div className="space-y-2">
                  {quickResults.orders.length > 0 && (
                    <div>
                      <p className="px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">سفارش‌ها</p>
                      {quickResults.orders.map((ord) => (
                        <button
                          key={ord.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setQuery('');
                            navigate(`/orders/${ord.id}`);
                          }}
                          className="w-full text-start px-2.5 py-2 rounded-lg hover:bg-[#F5F7FB] flex items-center justify-between text-xs"
                        >
                          <span className="font-medium text-[#182230]">{ord.customerName}</span>
                          <span className="font-numeric text-[#3867E8]" dir="ltr">
                            {ord.orderNumber || ord.id}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {quickResults.customers.length > 0 && (
                    <div>
                      <p className="px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">مشتریان</p>
                      {quickResults.customers.map((cus) => (
                        <button
                          key={cus.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setQuery('');
                            navigate(`/customers/${cus.id}`);
                          }}
                          className="w-full text-start px-2.5 py-2 rounded-lg hover:bg-[#F5F7FB] flex items-center justify-between text-xs"
                        >
                          <span className="font-medium text-[#182230]">{cus.fullName}</span>
                          <span className="font-numeric text-[#64748B]" dir="ltr">
                            {cus.phone}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Primary Quick Action */}
        <Link
          to="/orders/create"
          className="hidden sm:inline-flex items-center gap-1.5 h-9.5 px-4 rounded-xl bg-gradient-to-l from-[#3867E8] to-[#2c55cc] hover:from-[#2f5cd9] hover:to-[#244ab8] text-white text-xs font-semibold shadow-[0_6px_16px_-6px_rgba(56,103,232,0.65)] hover:shadow-[0_10px_22px_-6px_rgba(56,103,232,0.7)] hover:-translate-y-[1px] transition-all whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>سفارش جدید</span>
        </Link>

        {/* Theme Toggle */}
        <ThemeToggle />

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              const nextOpen = !notifOpen;
              setNotifOpen(nextOpen);
              setProfileOpen(false);
              if (nextOpen) {
                fetchNotifications({ silent: notifications.length > 0 });
              }
            }}
            aria-label="اعلان‌ها"
            aria-expanded={notifOpen}
            className="relative w-9.5 h-9.5 rounded-xl border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] hover:border-[#CBD5E1] flex items-center justify-center text-[#152238] transition-all"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#3867E8] text-white text-[10px] font-numeric font-bold flex items-center justify-center ring-2 ring-white shadow-sm">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="animate-dropdown-in absolute top-11.5 end-0 w-80 sm:w-96 bg-white border border-[#E3E8F0] rounded-2xl shadow-[0_16px_40px_-10px_rgba(21,34,56,0.18)] overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-[#E3E8F0] flex items-center justify-between">
                <span className="text-sm font-semibold text-[#182230]">اعلان‌های پنل</span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="text-xs text-[#3867E8] hover:underline font-medium"
                  >
                    علامت‌گذاری همه به عنوان خوانده‌شده
                  </button>
                )}
              </div>
              <div className="divide-y divide-[#E3E8F0] max-h-80 overflow-y-auto">
                {notificationsLoading && notifications.length === 0 ? (
                  <p className="text-xs text-[#64748B] text-center py-6">در حال دریافت اعلان‌ها...</p>
                ) : notifications.length === 0 ? (
                  <p className="text-xs text-[#64748B] text-center py-6">اعلانی ثبت نشده است.</p>
                ) : (
                  notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        if (!item.read) {
                          markNotificationRead(item.id);
                        }
                        if (item.route) {
                          navigate(item.route);
                        }
                      }}
                      className={`w-full text-start px-4 py-3 hover:bg-[#F5F7FB] transition-colors ${
                        !item.read ? 'bg-[#3867E8]/[0.05]' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          {!item.read && (
                            <span
                              aria-hidden="true"
                              style={{ backgroundColor: 'var(--accent)' }}
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                            />
                          )}
                          <span className={`text-xs truncate ${!item.read ? 'font-medium text-[#182230]' : 'font-normal text-[#475569]'}`}>
                            {item.title}
                          </span>
                        </span>
                        <span className="text-[11px] text-[#64748B] font-numeric shrink-0">
                          {item.date}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                        {item.description}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile Dropdown */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            aria-expanded={profileOpen}
            aria-label="منوی حساب کاربری"
            className="h-9.5 ps-2 pe-3 rounded-xl border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] hover:border-[#CBD5E1] flex items-center gap-2 transition-all"
          >
            <span className="w-6.5 h-6.5 rounded-lg bg-gradient-to-br from-[#152238] to-[#27406b] text-white text-xs font-bold flex items-center justify-center shrink-0">
              {profile.fullName.slice(0, 1)}
            </span>
            <span className="hidden sm:inline text-xs font-semibold text-[#182230] max-w-[110px] truncate">
              {profile.fullName}
            </span>
            <ChevronDown className={`w-3.5 h-3.5 text-[#64748B] transition-transform duration-200 ${profileOpen ? 'rotate-180' : ''}`} />
          </button>

          {profileOpen && (
            <div className="animate-dropdown-in absolute top-11.5 end-0 w-60 bg-white border border-[#E3E8F0] rounded-2xl shadow-[0_16px_40px_-10px_rgba(21,34,56,0.18)] py-1.5 z-50">
              <div className="px-3.5 py-2.5 border-b border-[#E3E8F0]">
                <p className="text-sm font-semibold text-[#182230] truncate">{profile.fullName}</p>
                <p className="text-xs text-[#64748B] font-numeric mt-0.5 text-end" dir="ltr">
                  {profile.phone || profile.username}
                </p>
              </div>
              <Link
                to="/profile"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-[#182230] hover:bg-[#F5F7FB]"
              >
                <User className="w-4 h-4 text-[#64748B]" />
                <span>پروفایل و امنیت</span>
              </Link>
              <Link
                to="/profile/change-password"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-[#182230] hover:bg-[#F5F7FB]"
              >
                <Lock className="w-4 h-4 text-[#64748B]" />
                <span>تغییر رمز عبور</span>
              </Link>
              <Link
                to="/wallet"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-[#182230] hover:bg-[#F5F7FB]"
              >
                <Wallet className="w-4 h-4 text-[#64748B]" />
                <span>کیف پول من</span>
              </Link>
              <div className="my-1 border-t border-[#E3E8F0]" />
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-[#D9534F] hover:bg-[#D9534F]/5"
              >
                <LogOut className="w-4 h-4" />
                <span>خروج از حساب</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
