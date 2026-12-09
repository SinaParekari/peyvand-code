import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Save, ShieldCheck, UserCheck } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { FormInput, FormTextarea } from '../../components/forms/FormControls.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { validatePasswordChange, validateProfileForm } from '../../utils/validators.js';

export default function ProfilePage() {
  const { profile, updateProfile } = useMemberApp();
  const { showToast } = useToast();

  const [profileForm, setProfileForm] = useState({
    fullName: profile.fullName,
    phone: profile.phone,
    email: profile.email || '',
    city: profile.city || '',
    address: profile.address || '',
  });
  const [profileErrors, setProfileErrors] = useState({});

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwErrors, setPwErrors] = useState({});
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    next: false,
    confirm: false,
  });

  const handleProfileSave = (e) => {
    e.preventDefault();
    const errs = validateProfileForm(profileForm);
    if (Object.keys(errs).length > 0) {
      setProfileErrors(errs);
      return;
    }
    updateProfile(profileForm);
    setProfileErrors({});
    showToast({
      title: 'اطلاعات پروفایل ذخیره شد',
      description: 'تغییرات اطلاعات شخصی مجاز شما با موفقیت به‌روزرسانی گردید.',
      type: 'success',
    });
  };

  const handlePasswordSave = (e) => {
    e.preventDefault();
    const errs = validatePasswordChange(pwForm);
    if (Object.keys(errs).length > 0) {
      setPwErrors(errs);
      return;
    }
    setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setPwErrors({});
    showToast({
      title: 'درخواست تغییر رمز عبور ثبت شد',
      description: 'رمز عبور جدید در نسخه متصل به سرور Django جایگزین خواهد شد.',
      type: 'success',
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="پروفایل عضو"
        subtitle="مشاهده و ویرایش اطلاعات شخصی مجاز، اطلاعات غیرقابل‌تغییر حامی شبکه و مدیریت امنیت حساب."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Editable Profile Form */}
        <section className="lg:col-span-7 bg-white border border-[#E3E8F0] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#E3E8F0]">
            <div>
              <h2 className="text-base font-semibold text-[#182230]">اطلاعات شخصی و تماس</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                فیلدهای نام کاربری، کد عضویت و ساختار معرف صرفاً خواندنی هستند.
              </p>
            </div>
            <StatusBadge status={profile.accountStatus} />
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput
                id="profile-username"
                label="نام کاربری (غیرقابل ویرایش)"
                dir="ltr"
                value={profile.username}
                disabled
              />
              <FormInput
                id="profile-memberCode"
                label="کد عضویت سازمانی"
                dir="ltr"
                value={profile.memberCode}
                disabled
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput
                id="profile-fullName"
                label="نام و نام خانوادگی"
                required
                value={profileForm.fullName}
                onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
                error={profileErrors.fullName}
              />
              <FormInput
                id="profile-phone"
                label="شماره موبایل"
                required
                dir="ltr"
                value={profileForm.phone}
                onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                error={profileErrors.phone}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput
                id="profile-email"
                label="ایمیل"
                type="email"
                dir="ltr"
                value={profileForm.email}
                onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                error={profileErrors.email}
              />
              <FormInput
                id="profile-city"
                label="شهر"
                value={profileForm.city}
                onChange={(e) => setProfileForm((p) => ({ ...p, city: e.target.value }))}
              />
            </div>

            <FormTextarea
              id="profile-address"
              label="نشانی محل سکونت"
              rows={2}
              value={profileForm.address}
              onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))}
            />

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="h-10 px-5 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
              >
                <Save className="w-4 h-4" />
                <span>به‌روزرسانی پروفایل</span>
              </button>
            </div>
          </form>
        </section>

        {/* Side Column: Account & Sponsor Read-Only + Change Password */}
        <div className="lg:col-span-5 space-y-6">
          {/* Read-Only Account & Sponsor Card */}
          <section className="bg-white border border-[#E3E8F0] rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#E3E8F0]">
              <UserCheck className="w-4 h-4 text-[#19A995]" />
              <h2 className="text-sm font-semibold text-[#182230]">اطلاعات عضویت و حامی مستقیم (فقط خواندنی)</h2>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between py-1.5 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">تاریخ عضویت</span>
                <span className="font-numeric font-medium text-[#182230]">{profile.registrationDate}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">رتبه فعلی</span>
                <span className="font-medium text-[#3867E8]">{profile.currentRank}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">نام حامی مستقیم (Sponsor)</span>
                <span className="font-semibold text-[#182230]">{profile.sponsor.fullName}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">کد عضویت حامی</span>
                <span className="font-numeric text-[#182230]" dir="ltr">
                  {profile.sponsor.memberCode}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-[#64748B]">رتبه حامی</span>
                <span className="text-[#182230]">{profile.sponsor.rank}</span>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] flex items-start gap-2 text-xs text-[#64748B] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#19A995] shrink-0 mt-0.5" />
              <span>
                اطلاعات حامی و جایگاه عضو در سلسله‌مراتب شبکه ثابت است و از طریق پنل عضو قابل تغییر نیست.
              </span>
            </div>
          </section>

          {/* Change Password Form */}
          <section className="bg-white border border-[#E3E8F0] rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#E3E8F0]">
              <Lock className="w-4 h-4 text-[#3867E8]" />
              <h2 className="text-sm font-semibold text-[#182230]">تغییر رمز عبور</h2>
            </div>

            <form onSubmit={handlePasswordSave} className="space-y-4" noValidate>
              <FormInput
                id="pw-current"
                label="رمز عبور فعلی"
                required
                dir="ltr"
                type={showPasswords.current ? 'text' : 'password'}
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                error={pwErrors.currentPassword}
                endAdornment={
                  <button
                    type="button"
                    onClick={() => setShowPasswords((s) => ({ ...s, current: !s.current }))}
                    aria-label={showPasswords.current ? 'مخفی کردن رمز عبور فعلی' : 'نمایش رمز عبور فعلی'}
                    className="text-[#64748B] hover:text-[#182230] p-1"
                  >
                    {showPasswords.current ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />

              <FormInput
                id="pw-new"
                label="رمز عبور جدید"
                required
                dir="ltr"
                type={showPasswords.next ? 'text' : 'password'}
                value={pwForm.newPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                error={pwErrors.newPassword}
                hint="حداقل ۸ کاراکتر شامل حروف انگلیسی و عدد"
                endAdornment={
                  <button
                    type="button"
                    onClick={() => setShowPasswords((s) => ({ ...s, next: !s.next }))}
                    aria-label={showPasswords.next ? 'مخفی کردن رمز عبور جدید' : 'نمایش رمز عبور جدید'}
                    className="text-[#64748B] hover:text-[#182230] p-1"
                  >
                    {showPasswords.next ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />

              <FormInput
                id="pw-confirm"
                label="تکرار رمز عبور جدید"
                required
                dir="ltr"
                type={showPasswords.confirm ? 'text' : 'password'}
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                error={pwErrors.confirmPassword}
                endAdornment={
                  <button
                    type="button"
                    onClick={() => setShowPasswords((s) => ({ ...s, confirm: !s.confirm }))}
                    aria-label={showPasswords.confirm ? 'مخفی کردن تکرار رمز عبور' : 'نمایش تکرار رمز عبور'}
                    className="text-[#64748B] hover:text-[#182230] p-1"
                  >
                    {showPasswords.confirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />

              <button
                type="submit"
                className="w-full h-10 rounded-lg bg-[#152238] hover:bg-[#1e3152] text-white text-sm font-medium transition-colors"
              >
                ذخیره رمز عبور جدید
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
