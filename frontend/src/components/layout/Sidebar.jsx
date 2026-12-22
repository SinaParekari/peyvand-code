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

const NAV_SECTIONS = [
  { title: 'اصلی', routes: ['/', '/orders', '/customers'] },
  { title: 'شبکه و درآمد', routes: ['/network', '/referral', '/commissions', '/rank'] },
  { title: 'مالی و حساب', routes: ['/wallet', '/payouts', '/profile'] },
];

export function SidebarItem({ item, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `group relative flex items-center gap-3 px-3.5 h-10 rounded-xl text-sm font-medium transition-all duration-200 whitespace-nowrap ${
          isActive
            ? 'bg-gradient-to-l from-[#3867E8] to-[#2f5cd9] text-white shadow-[0_8px_20px_-8px_rgba(56,103,232,0.75)]'
            : 'text-[#A8B8D1] hover:bg-white/[0.07] hover:text-white'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span
              aria-hidden="true"
              className="absolute start-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-e-full bg-[#19A995]"
            />
          )}
          <Icon
            className={`w-[18px] h-[18px] shrink-0 transition-transform duration-200 ${
              isActive ? 'text-white' : 'text-[#7F94B5] group-hover:text-white group-hover:scale-105'
            }`}
          />
          <span>{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

function SidebarContent({ profile, onLogout, onCloseMobile }) {
  const itemByRoute = Object.fromEntries(MEMBER_NAV_ITEMS.map((item) => [item.to, item]));

  return (
    <div className="relative flex flex-col h-full bg-gradient-to-b from-[#172640] via-[#142238] to-[#0E182A] text-white select-none overflow-hidden">
      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -start-16 w-56 h-56 rounded-full bg-[#3867E8]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-12 -end-20 w-48 h-48 rounded-full bg-[#19A995]/10 blur-3xl"
      />

      {/* Brand Header */}
      <div className="relative z-10 h-16 px-5 border-b border-white/[0.08] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="keep-light w-9 h-9 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(0,0,0,0.22)] ring-1 ring-white/20">
            <img
              src="/assets/aistudio/logo_f5146daa.svg"
              alt="لوگوی پیوند"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold tracking-tight text-white">پیوند</span>
              <span className="text-[10px] font-semibold tracking-[0.12em] text-[#19A995] ltr-inline">
                PEYVAND
              </span>
            </div>
            <p className="text-[11px] text-[#9FB1CC] truncate">یک شبکه، مدیریت شفاف</p>
          </div>
        </div>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="بستن منو"
            className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center text-[#AAB9D0] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Member Identification Section */}
      <div className="relative z-10 px-4 py-4 border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-3 bg-gradient-to-l from-white/[0.08] to-white/[0.03] border border-white/[0.1] rounded-2xl p-3 shadow-inner">
          <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-[#3867E8] to-[#19A995] text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-md">
            {profile.fullName.slice(0, 1)}
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -end-0.5 w-3 h-3 rounded-full bg-[#159B76] ring-2 ring-[#142238]"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">{profile.fullName}</p>
            <p className="text-[11px] text-[#B7C6DC] truncate mt-0.5">{profile.currentRank}</p>
            <p className="text-[11px] text-[#35D0BA] font-numeric mt-0.5" dir="ltr">
              {profile.memberCode}
            </p>
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav
        aria-label="منوی اصلی پنل عضو"
        className="relative z-10 flex-1 overflow-y-auto sidebar-scroll px-3 py-4 space-y-5"
      >
        {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="space-y-1">
            <p className="px-3.5 mb-1.5 text-[10px] font-semibold tracking-wider text-[#6E84A8]">
              {section.title}
            </p>
            {section.routes
              .map((route) => itemByRoute[route])
              .filter(Boolean)
              .map((item) => (
                <SidebarItem key={item.to} item={item} onNavigate={onCloseMobile} />
              ))}
          </div>
        ))}
      </nav>

      {/* Logout Footer */}
      <div className="relative z-10 p-3 border-t border-white/[0.08] shrink-0">
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3.5 h-10 rounded-xl text-sm font-medium text-[#A8B8D1] hover:text-[#FCA5A5] hover:bg-[#D9534F]/15 transition-all duration-200"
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
    <aside className="hidden lg:block w-[268px] shrink-0 sticky top-0 h-screen border-e border-white/[0.06] shadow-[4px_0_24px_rgba(14,24,42,0.08)]">
      <SidebarContent profile={profile} onLogout={onLogout} />
    </aside>
  );
}

export function MobileNavigation({ open, onClose, profile, onLogout }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="منوی ناوبری موبایل">
      <div className="w-[276px] max-w-[85vw] h-full shadow-2xl">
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
        className="flex-1 bg-[#0E182A]/60 backdrop-blur-[2px]"
      />
    </div>
  );
}
