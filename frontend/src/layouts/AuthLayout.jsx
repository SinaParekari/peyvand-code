import React from 'react';
import { ShieldCheck, Network, LockKeyhole } from 'lucide-react';
import ThemeToggle from '../components/common/ThemeToggle.jsx';

function GeometricNetworkBackdrop({ dark = false }) {
  const strokeColor = dark ? '#FFFFFF' : '#152238';
  const accentColor = '#19A995';
  const lineOpacity = dark ? '0.07' : '0.05';
  const nodeOpacity = dark ? '0.16' : '0.09';

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 w-full h-full"
      preserveAspectRatio="xMidYMid slice"
      viewBox="0 0 640 800"
      fill="none"
    >
      <g stroke={strokeColor} strokeOpacity={lineOpacity} strokeWidth="1">
        <path d="M-40 140 L160 220 L340 120 L540 210 L700 130" />
        <path d="M-20 420 L180 350 L370 460 L560 360 L690 450" />
        <path d="M60 720 L230 580 L430 660 L620 560" />
        <path d="M160 220 L180 350 L230 580" />
        <path d="M340 120 L370 460 L430 660" />
        <path d="M540 210 L560 360 L620 560" />
      </g>
      <g fill={strokeColor} fillOpacity={nodeOpacity}>
        <circle cx="160" cy="220" r="3.5" />
        <circle cx="340" cy="120" r="3.5" />
        <circle cx="540" cy="210" r="3.5" />
        <circle cx="180" cy="350" r="3.5" />
        <circle cx="370" cy="460" r="4" />
        <circle cx="560" cy="360" r="3.5" />
        <circle cx="230" cy="580" r="3.5" />
        <circle cx="430" cy="660" r="3.5" />
      </g>
      <circle cx="370" cy="460" r="8" stroke={accentColor} strokeOpacity={dark ? '0.32' : '0.18'} strokeWidth="1.25" />
      <circle cx="160" cy="220" r="7" stroke={accentColor} strokeOpacity={dark ? '0.25' : '0.14'} strokeWidth="1.25" />
    </svg>
  );
}

function BrandMark({ compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`${
          compact ? 'w-10 h-10 p-2 rounded-lg' : 'w-12 h-12 p-2.5 rounded-xl'
        } bg-[#152238] border border-white/15 flex items-center justify-center shrink-0`}
      >
        <img
          src="/assets/aistudio/logo_f5146daa.svg"
          alt="لوگوی رسمی پیوند"
          className="w-full h-full object-contain"
        />
      </div>
      <div className="min-w-0">
        <div className="flex items-baseline gap-2">
          <span className={`${compact ? 'text-base' : 'text-lg'} font-bold tracking-tight text-[#182230]`}>
            پیوند
          </span>
          <span
            dir="ltr"
            className="text-xs font-semibold tracking-[0.14em] text-[#64748B] font-numeric uppercase"
          >
            PEYVAND
          </span>
        </div>
        <p className="text-xs text-[#64748B] mt-0.5">یک شبکه، مدیریت شفاف</p>
      </div>
    </div>
  );
}

const TRUST_HIGHLIGHTS = [
  {
    icon: Network,
    title: 'ساختار یکپارچه عملیات شبکه',
    description: 'مدیریت شفاف سفارش‌ها، مشتریان، پورسانت‌ها و کیف پول در یک سامانه متمرکز.',
  },
  {
    icon: ShieldCheck,
    title: 'دسترسی مبتنی بر نقش سازمانی',
    description: 'هدایت خودکار مدیران، اپراتورها و اعضای شبکه فروش به پنل اختصاصی هر نقش.',
  },
  {
    icon: LockKeyhole,
    title: 'احراز هویت امن و استاندارد',
    description: 'محافظت از حساب کاربری با کنترل‌های اعتبارسنجی دقیق و مدیریت رمز عبور.',
  },
];

export default function AuthLayout({
  variant = 'centered',
  title,
  description,
  children,
  footerNote,
}) {
  if (variant === 'split') {
    return (
      <div className="min-h-screen app-canvas lg:grid lg:grid-cols-12">
        {/* Right Brand Panel (Start column in RTL) */}
        <aside className="hidden lg:flex lg:col-span-5 relative overflow-hidden bg-gradient-to-br from-[#172640] via-[#132036] to-[#0D1626] text-white flex-col justify-between p-10 xl:p-12">
          <GeometricNetworkBackdrop dark />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -end-20 w-72 h-72 rounded-full bg-[#3867E8]/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -start-16 w-72 h-72 rounded-full bg-[#19A995]/15 blur-3xl"
          />

          <div className="relative z-10">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/20 p-2.5 flex items-center justify-center shrink-0 shadow-[0_8px_24px_rgba(0,0,0,0.2)]">
                <img
                  src="/assets/aistudio/logo_f5146daa.svg"
                  alt="لوگوی رسمی پیوند"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-xl font-bold tracking-tight text-white">پیوند</span>
                  <span
                    dir="ltr"
                    className="text-xs font-semibold tracking-[0.16em] text-[#94A3B8] font-numeric uppercase"
                  >
                    PEYVAND
                  </span>
                </div>
                <p className="text-xs text-[#CBD5E1] mt-0.5">یک شبکه، مدیریت شفاف</p>
              </div>
            </div>

            <div className="mt-14 max-w-md">
              <p
                dir="ltr"
                className="text-xs font-medium tracking-[0.12em] uppercase text-[#19A995] font-numeric text-end"
              >
                One Network. Clear Operations.
              </p>
              <h2 className="mt-3 text-2xl xl:text-[26px] font-bold leading-snug text-white">
                درگاه ورود رسمی به سامانه مدیریت شبکه پیوند
              </h2>
              <p className="mt-3 text-sm text-[#CBD5E1] leading-7">
                با حساب کاربری سازمانی یا عضویت رسمی خود وارد شوید تا به ابزارهای مدیریت فروش،
                گزارش‌های مالی و ساختار شبکه دسترسی داشته باشید.
              </p>
            </div>

            <div className="mt-10 pt-8 border-t border-white/10 space-y-5 max-w-md">
              {TRUST_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-3.5 p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] backdrop-blur-xs">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#19A995]/25 to-[#3867E8]/20 border border-white/15 flex items-center justify-center text-[#35D0BA] shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                      <p className="text-xs text-[#A8B8D1] mt-1 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="relative z-10 pt-8 border-t border-white/10 flex items-center justify-between text-xs text-[#94A3B8]">
            <span>پلتفرم مدیریت شبکه پیوند</span>
            <span dir="ltr" className="font-numeric">
              PEYVAND Platform
            </span>
          </div>
        </aside>

        {/* Form Column */}
        <main className="lg:col-span-7 min-h-screen flex flex-col justify-between px-4 sm:px-8 py-8 sm:py-12 relative">
          <div className="absolute top-5 end-5 z-20">
            <ThemeToggle />
          </div>
          {/* Mobile / Tablet Brand Header */}
          <div className="lg:hidden w-full max-w-[460px] mx-auto mb-6">
            <BrandMark compact />
          </div>

          <div className="flex-1 flex items-center justify-center">
            <div className="w-full max-w-[468px] animate-fade-up">
              <div className="bg-white border border-[#E3E8F0] rounded-2xl p-6 sm:p-8 shadow-[0_2px_6px_rgba(21,34,56,0.04),0_20px_48px_-16px_rgba(21,34,56,0.12)]">
                {(title || description) && (
                  <header className="mb-6">
                    {title && (
                      <h1 className="text-xl sm:text-2xl font-bold text-[#182230] tracking-tight">
                        {title}
                      </h1>
                    )}
                    {description && (
                      <p className="mt-2 text-sm text-[#64748B] leading-relaxed">{description}</p>
                    )}
                  </header>
                )}
                {children}
              </div>

              {footerNote && <div className="mt-5">{footerNote}</div>}
            </div>
          </div>

          <footer className="mt-8 text-center text-xs text-[#64748B]">
            <span>سامانه مدیریت شبکه پیوند</span>
            <span className="mx-2 text-[#CBD5E1]">•</span>
            <span dir="ltr" className="font-numeric">
              One Network. Clear Operations.
            </span>
          </footer>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative overflow-hidden app-canvas flex flex-col justify-between px-4 sm:px-6 py-8 sm:py-12">
      <div className="fixed top-5 end-5 z-20">
        <ThemeToggle />
      </div>
      <GeometricNetworkBackdrop />

      <div className="relative z-10 flex-1 flex flex-col items-center justify-center">
        <div className="w-full max-w-[468px] animate-fade-up">
          <div className="mb-6 flex justify-center">
            <BrandMark />
          </div>

          <main className="bg-white border border-[#E3E8F0] rounded-2xl p-6 sm:p-8 shadow-[0_2px_6px_rgba(21,34,56,0.04),0_20px_48px_-16px_rgba(21,34,56,0.12)]">
            {(title || description) && (
              <header className="mb-6">
                {title && (
                  <h1 className="text-xl font-bold text-[#182230] tracking-tight">{title}</h1>
                )}
                {description && (
                  <p className="mt-2 text-sm text-[#64748B] leading-relaxed">{description}</p>
                )}
              </header>
            )}
            {children}
          </main>

          {footerNote && <div className="mt-5">{footerNote}</div>}
        </div>
      </div>

      <footer className="relative z-10 mt-8 text-center text-xs text-[#64748B]">
        <span>سامانه مدیریت شبکه پیوند</span>
        <span className="mx-2 text-[#CBD5E1]">•</span>
        <span dir="ltr" className="font-numeric">
          One Network. Clear Operations.
        </span>
      </footer>
    </div>
  );
}
