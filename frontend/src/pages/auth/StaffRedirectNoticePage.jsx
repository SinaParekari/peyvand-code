import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, LayoutDashboard, LogOut, ShieldCheck } from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { ROLE_LABELS_FA, USER_ROLES } from '../../utils/authValidators.js';

export default function StaffRedirectNoticePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { authUser: contextUser, logout } = useMemberApp();
  const authUser = location.state?.authUser || contextUser;
  const roleKey = authUser?.role || USER_ROLES.SUPER_ADMIN;
  const roleLabel = ROLE_LABELS_FA[roleKey] || roleKey;

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <AuthLayout variant="centered">
      <div className="text-center">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[#152238]/8 border border-[#E3E8F0] flex items-center justify-center text-[#152238]">
          <ShieldCheck className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#182230]">مسیر داشبورد کارکنان</h1>
        <p className="mt-2 text-sm text-[#64748B] leading-relaxed">
          هدایت مبتنی بر نقش برای حساب کاربری شما با موفقیت انجام شد.
        </p>
      </div>

      <dl className="mt-5 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] p-4 space-y-2.5 text-xs sm:text-sm">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#64748B]">کاربر واردشده</dt>
          <dd className="font-semibold text-[#182230]">{authUser?.fullName || 'کاربر پنل کارکنان'}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#64748B]">نقش کاربری</dt>
          <dd className="font-medium text-[#152238]">{roleLabel}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#64748B]">مسیر مقصد</dt>
          <dd dir="ltr" className="font-numeric font-medium text-[#3867E8]">
            /staff/dashboard
          </dd>
        </div>
      </dl>

      <p className="mt-4 text-xs text-[#64748B] leading-relaxed">
        صفحات اختصاصی پنل کارکنان (مدیریت ارشد، مدیر مجموعه و اپراتور) خارج از محدوده ماژول پنل
        عضو فعلی قرار دارد و پس از اتصال به پنل کارکنان Django در همین مسیر بارگذاری می‌شود.
      </p>

      <div className="mt-6 space-y-2.5">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full h-10 sm:h-11 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>خروج و ورود با حساب کاربری دیگر</span>
        </button>
        <Link
          to="/login"
          className="w-full h-10 px-4 rounded-lg border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] text-sm font-medium text-[#182230] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>بازگشت به صفحه ورود</span>
        </Link>
        <Link
          to="/"
          className="w-full h-10 px-4 rounded-lg border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] text-sm font-medium text-[#182230] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <LayoutDashboard className="w-4 h-4 shrink-0 text-[#64748B]" aria-hidden="true" />
          <span>مشاهده پنل عضو پیوند</span>
        </Link>
      </div>
    </AuthLayout>
  );
}
