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
        <div className="bg-white border border-[#E3E8F0] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold text-[#64748B]">کد معرف اختصاصی شما</span>
            <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
              اعضای جدید می‌توانند این کد را هنگام ثبت‌نام در سامانه به عنوان حامی مستقیم (Sponsor) وارد کنند.
            </p>
            <div className="mt-4 p-4 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] flex items-center justify-between gap-3">
              <code
                dir="ltr"
                className="text-lg sm:text-xl font-bold font-numeric tracking-wider text-[#152238]"
              >
                {profile.referralCode}
              </code>
              <button
                type="button"
                onClick={() => copyText(profile.referralCode, 'کد معرف')}
                className="h-9 px-3.5 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>کپی کد</span>
              </button>
            </div>
          </div>
          <p className="mt-4 text-xs text-[#64748B]">
            کد عضویت سازمانی شما: <span className="font-numeric font-medium text-[#182230]" dir="ltr">{profile.memberCode}</span>
          </p>
        </div>

        <div className="bg-white border border-[#E3E8F0] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold text-[#64748B]">لینک معرفی اختصاصی</span>
            <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
              این لینک شناسه معرفی شما را برای فرآیند عضویت اعضای جدید نگهداری می‌کند.
            </p>
            <div className="mt-4 p-3.5 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] flex items-center justify-between gap-2">
              <code
                dir="ltr"
                className="text-xs sm:text-sm font-numeric text-[#182230] truncate"
              >
                {profile.referralLink}
              </code>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => copyText(profile.referralLink, 'لینک معرف')}
              className="h-10 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
            >
              <Copy className="w-4 h-4" />
              <span>کپی لینک معرف</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="h-10 px-4 rounded-lg bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] text-[#152238] text-sm font-medium inline-flex items-center gap-2 transition-colors"
            >
              <Share2 className="w-4 h-4 text-[#19A995]" />
              <span>اشتراک‌گذاری لینک</span>
            </button>
          </div>
        </div>
      </div>

      {/* How Referral Attribution Works */}
      <div className="bg-white border border-[#E3E8F0] rounded-xl p-6 space-y-4">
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
      <div className="bg-white border border-[#E6A23C]/40 rounded-xl p-5 flex items-start gap-3">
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
