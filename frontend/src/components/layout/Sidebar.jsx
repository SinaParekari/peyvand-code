import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingBag,
  Users,
  Network,
  Share2,
  Percent,
  Award,
  Wallet,
  Banknote,
  UserCircle2,
  LogOut,
  X,
} from 'lucide-react';

export const MEMBER_NAV_ITEMS = [
  { to: '/', label: 'داشبورد', icon: LayoutDashboard, end: true },
  { to: '/orders', label: 'سفارش‌ها', icon: ShoppingBag },
  { to: '/customers', label: 'مشتریان', icon: Users },
  { to: '/network', label: 'شبکه من', icon: Network },
  { to: '/referral', label: 'معرفی و دعوت', icon: Share2 },
  { to: '/commissions', label: 'پورسانت‌ها', icon: Percent },
  { to: '/rank', label: 'رتبه من', icon: Award },
  { to: '/wallet', label: 'کیف پول', icon: Wallet },
  { to: '/payouts', label: 'برداشت‌ها', icon: Banknote },
  { to: '/profile', label: 'پروفایل', icon: UserCircle2 },
];

export function SidebarItem({ item, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3.5 h-10 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
          isActive
            ? 'bg-[#3867E8] text-white'
            : 'text-[#AAB9D0] hover:bg-white/[0.06] hover:text-white'
        }`
      }
    >
      <Icon className="w-[18px] h-[18px] shrink-0" />
      <span>{item.label}</span>
    </NavLink>
  );
}

function SidebarContent({ profile, onLogout, onCloseMobile }) {
  return (
    <div className="flex flex-col h-full bg-[#152238] text-white select-none">
      {/* Brand Header */}
      <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-white p-1.5 flex items-center justify-center shrink-0">
            <img
              src="/assets/aistudio/logo_f5146daa.svg"
              alt="لوگوی پیوند"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold tracking-tight text-white">پیوند</span>
              <span className="text-[11px] font-medium text-[#19A995] ltr-inline">PEYVAND</span>
            </div>
            <p className="text-[11px] text-[#AAB9D0] truncate">یک شبکه، مدیریت شفاف</p>
          </div>
        </div>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="بستن منو"
            className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center text-[#AAB9D0] hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Member Identification Section */}
      <div className="px-4 py-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 bg-white/[0.05] border border-white/[0.08] rounded-lg p-3">
          <div className="w-10 h-10 rounded-lg bg-[#3867E8]/25 border border-[#3867E8]/40 text-white font-bold text-sm flex items-center justify-center shrink-0">
            {profile.fullName.slice(0, 1)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">{profile.fullName}</p>
            <p className="text-xs text-[#AAB9D0] truncate mt-0.5">{profile.currentRank}</p>
            <p className="text-[11px] text-[#19A995] font-numeric mt-0.5" dir="ltr">
              {profile.memberCode}
            </p>
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav aria-label="منوی اصلی پنل عضو" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {MEMBER_NAV_ITEMS.map((item) => (
          <SidebarItem key={item.to} item={item} onNavigate={onCloseMobile} />
        ))}
      </nav>

      {/* Logout Footer */}
      <div className="p-3 border-t border-white/10 shrink-0">
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3.5 h-10 rounded-lg text-sm font-medium text-[#AAB9D0] hover:text-white hover:bg-[#D9534F]/20 transition-colors"
        >
          <LogOut className="w-[18px] h-[18px] shrink-0" />
          <span>خروج از حساب</span>
        </button>
      </div>
    </div>
  );
}

export default function Sidebar({ profile, onLogout }) {
  return (
    <aside className="hidden lg:block w-[264px] shrink-0 sticky top-0 h-screen border-e border-white/10">
      <SidebarContent profile={profile} onLogout={onLogout} />
    </aside>
  );
}

export function MobileNavigation({ open, onClose, profile, onLogout }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="منوی ناوبری موبایل">
      <div className="w-[272px] max-w-[85vw] h-full shadow-2xl">
        <SidebarContent
          profile={profile}
          onLogout={() => {
            onClose();
            onLogout();
          }}
          onCloseMobile={onClose}
        />
      </div>
      <button
        type="button"
        aria-label="بستن پس‌زمینه منو"
        onClick={onClose}
        className="flex-1 bg-[#152238]/55"
      />
    </div>
  );
}
