import React from 'react';
import { Copy, Share2, Info, Users, CheckCircle2, ShieldAlert } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

export default function ReferralPage() {
  const { profile } = useMemberApp();
  const { showToast } = useToast();

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast({
        title: `${label} کپی شد`,
        description: text,
        type: 'success',
      });
    } catch {
      showToast({
        title: `کپی ${label}`,
        description: `امکان دسترسی به کلیپ‌بورد نبود. مقدار: ${text}`,
        type: 'info',
      });
    }
  };

  const handleShare = async () => {
    const sharePayload = {
      title: 'دعوت به شبکه پیوند (PEYVAND)',
      text: `با کد معرف ${profile.referralCode} در شبکه پیوند عضو شوید.`,
      url: profile.referralLink,
    };

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share(sharePayload);
        showToast({ title: 'لینک معرف با موفقیت به اشتراک گذاشته شد', type: 'success' });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyText(profile.referralLink, 'لینک معرف (جایگزین اشتراک‌گذاری)');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="معرفی و لینک دعوت"
        subtitle="کد و لینک اختصاصی شما برای انتساب اعضای جدید به عنوان زیرمجموعه مستقیم در شبکه پیوند."
      />

      {/* Referral Code & Link Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#172640] via-[#152238] to-[#0E182A] text-white p-6 flex flex-col justify-between shadow-[0_14px_34px_-12px_rgba(21,34,56,0.36)]">
          <div aria-hidden="true" className="pointer-events-none absolute -top-16 -end-16 w-48 h-48 rounded-full bg-[#3867E8]/25 blur-3xl" />
          <div className="relative z-10">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold text-[#5CEAD5]">
              کد معرف اختصاصی شما
            </span>
            <p className="text-xs text-[#B7C6DC] mt-2.5 leading-relaxed">
              اعضای جدید می‌توانند این کد را هنگام ثبت‌نام در سامانه به عنوان حامی مستقیم (Sponsor) وارد کنند.
            </p>
            <div className="mt-4 p-4 rounded-2xl bg-white/[0.08] border border-white/15 backdrop-blur-xs flex items-center justify-between gap-3">
              <code
                dir="ltr"
                className="text-lg sm:text-xl font-bold font-numeric tracking-widest text-white"
              >
                {profile.referralCode}
              </code>
              <button
                type="button"
                onClick={() => copyText(profile.referralCode, 'کد معرف')}
                className="h-9.5 px-4 rounded-xl bg-[#3867E8] hover:bg-[#4775f5] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-[0_6px_16px_-6px_rgba(56,103,232,0.8)] transition-all shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>کپی کد</span>
              </button>
            </div>
          </div>
          <p className="relative z-10 mt-4 text-xs text-[#9FB1CC]">
            کد عضویت سازمانی شما: <span className="font-numeric font-semibold text-white" dir="ltr">{profile.memberCode}</span>
          </p>
        </div>

        <div className="surface-card p-6 flex flex-col justify-between">
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#19A995]/12 text-[#0F7668] text-[11px] font-semibold">
              لینک معرفی اختصاصی
            </span>
            <p className="text-xs text-[#64748B] mt-2.5 leading-relaxed">
              این لینک شناسه معرفی شما را برای فرآیند عضویت اعضای جدید نگهداری می‌کند.
            </p>
            <div className="mt-4 p-3.5 rounded-2xl bg-[#F5F7FB] border border-[#E3E8F0] flex items-center justify-between gap-2">
              <code
                dir="ltr"
                className="text-xs sm:text-sm font-numeric text-[#152238] truncate"
              >
                {profile.referralLink}
              </code>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => copyText(profile.referralLink, 'لینک معرف')}
              className="h-10 px-4.5 rounded-xl bg-gradient-to-l from-[#3867E8] to-[#2c55cc] hover:from-[#2f5cd9] hover:to-[#244ab8] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-[0_6px_16px_-6px_rgba(56,103,232,0.6)] transition-all"
            >
              <Copy className="w-4 h-4" />
              <span>کپی لینک معرف</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="h-10 px-4.5 rounded-xl bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] hover:border-[#CBD5E1] text-[#152238] text-sm font-semibold inline-flex items-center gap-2 transition-all"
            >
              <Share2 className="w-4 h-4 text-[#19A995]" />
              <span>اشتراک‌گذاری لینک</span>
            </button>
          </div>
        </div>
      </div>

      {/* How Referral Attribution Works */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-[#19A995]" />
          <h2 className="text-base font-semibold text-[#182230]">نحوه عملکرد انتساب معرف در پیوند</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
          <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0]">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#182230]">
              <CheckCircle2 className="w-4 h-4 text-[#159B76]" />
              <span>۱. انتساب عضو جدید</span>
            </div>
            <p className="mt-2 text-xs text-[#64748B] leading-relaxed">
              زمانی که فرد جدیدی با کد معرف شما در سامانه ثبت‌نام کند، شما به عنوان حامی مستقیم (Direct Sponsor) وی ثبت می‌شوید و این رابطه قابل ویرایش دستی نیست.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0]">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#182230]">
              <CheckCircle2 className="w-4 h-4 text-[#159B76]" />
              <span>۲. ثبت سفارش مشتریان</span>
            </div>
            <p className="mt-2 text-xs text-[#64748B] leading-relaxed">
              مشتریان حساب کاربری ندارند؛ هنگام ثبت سفارش توسط شما در بخش «سفارش جدید»، انتساب فروش و امتیاز BV مستقیماً به حساب عضو شما انجام می‌شود.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0]">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#182230]">
              <CheckCircle2 className="w-4 h-4 text-[#159B76]" />
              <span>۳. محاسبه پورسانت شبکه</span>
            </div>
            <p className="mt-2 text-xs text-[#64748B] leading-relaxed">
              فروش تاییدشده اعضای زیرمجموعه در پایان هر چرخه ماهانه مطابق قوانین رتبه و ساختار تک‌سطحی (Unilevel) توسط سرور محاسبه می‌گردد.
            </p>
          </div>
        </div>
      </div>

      {/* Explicit MVP Limitation Notice */}
      <div className="bg-[#E6A23C]/[0.06] border border-[#E6A23C]/35 rounded-2xl p-5 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#E6A23C] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#182230]">محدودیت نسخه فعلی (MVP) لینک معرفی</h3>
          <p className="text-xs text-[#64748B] leading-relaxed">
            لینک معرفی در نسخه فعلی صرفاً جهت انتساب معرف استفاده می‌شود و شامل فروشگاه عمومی اینترنتی یا فرآیند ثبت‌نام و خرید مستقل برای مشتریان نیست. برای فروش به مشتریان خود، از بخش «مشتریان» و «ثبت سفارش جدید» در همین پنل استفاده کنید.
          </p>
        </div>
      </div>

      <div className="bg-[#F5F7FB] border border-[#E3E8F0] rounded-xl p-4 flex items-start gap-2.5 text-xs text-[#64748B]">
        <Info className="w-4 h-4 text-[#3867E8] shrink-0 mt-0.5" />
        <span>
          در نسخه‌های آتی، صفحه فرود عمومی معرفی (Public Referral Landing Page) به پلتفرم اضافه خواهد شد؛ اما ساختار کد معرف فعلی شما ثابت و معتبر باقی می‌ماند.
        </span>
      </div>
    </div>
  );
}
