import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, Save, ShieldCheck, UserCheck } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { AuthAlert } from '../../components/auth/AuthFormElements.jsx';
import { FormInput, FormTextarea } from '../../components/forms/FormControls.jsx';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { authService } from '../../services/authService.js';
import { validatePasswordChange, validateProfileForm } from '../../utils/validators.js';

export default function ProfilePage() {
  const { profile, profileMetaLoading, fetchProfileMeta, updateProfile } = useMemberApp();
  const { showToast } = useToast();

  const [profileForm, setProfileForm] = useState({
    firstName: profile.firstName || '',
    lastName: profile.lastName || '',
    email: profile.email || '',
    city: profile.city || '',
    address: profile.address || '',
    iban: profile.iban || '',
  });
  const [profileErrors, setProfileErrors] = useState({});
  const [profileFeedback, setProfileFeedback] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwErrors, setPwErrors] = useState({});
  const [pwFeedback, setPwFeedback] = useState(null);
  const [pwLoading, setPwLoading] = useState(false);
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    next: false,
    confirm: false,
  });

  useEffect(() => {
    setProfileForm({
      firstName: profile.firstName || '',
      lastName: profile.lastName || '',
      email: profile.email || '',
      city: profile.city || '',
      address: profile.address || '',
      iban: profile.iban || '',
    });
  }, [profile]);

  useEffect(() => {
    fetchProfileMeta();
  }, [fetchProfileMeta]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileFeedback(null);

    const errs = validateProfileForm(profileForm);
    if (Object.keys(errs).length > 0) {
      setProfileErrors(errs);
      return;
    }

    setProfileErrors({});
    setProfileLoading(true);
    try {
      const result = await updateProfile(profileForm);
      if (!result.ok) {
        const fieldMap = {
          first_name: 'firstName',
          last_name: 'lastName',
          email: 'email',
          city: 'city',
          address: 'address',
          iban: 'iban',
        };
        const mappedErrors = {};
        if (result.fieldErrors) {
          Object.entries(result.fieldErrors).forEach(([key, value]) => {
            mappedErrors[fieldMap[key] || key] = value;
          });
        }
        if (Object.keys(mappedErrors).length > 0) {
          setProfileErrors(mappedErrors);
        }
        setProfileFeedback({
          variant: 'error',
          title: 'به‌روزرسانی پروفایل انجام نشد',
          message: result.message,
        });
        return;
      }

      setProfileFeedback({
        variant: 'success',
        title: 'اطلاعات پروفایل ذخیره شد',
        message: 'تغییرات اطلاعات شخصی شما با موفقیت در سرور ثبت گردید.',
      });
      showToast({
        title: 'اطلاعات پروفایل ذخیره شد',
        description: 'تغییرات اطلاعات شخصی مجاز شما با موفقیت به‌روزرسانی گردید.',
        type: 'success',
      });
    } finally {
      setProfileLoading(false);
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    setPwFeedback(null);

    const errs = validatePasswordChange(pwForm);
    if (Object.keys(errs).length > 0) {
      setPwErrors(errs);
      return;
    }

    setPwErrors({});
    setPwLoading(true);
    try {
      const result = await authService.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
        confirmPassword: pwForm.confirmPassword,
      });

      if (!result.ok) {
        if (result.fieldErrors && Object.keys(result.fieldErrors).length > 0) {
          setPwErrors(result.fieldErrors);
        }
        setPwFeedback({
          variant: 'error',
          title: 'تغییر رمز عبور انجام نشد',
          message: result.message,
        });
        return;
      }

      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwFeedback({
        variant: 'success',
        title: 'رمز عبور با موفقیت تغییر یافت',
        message: result.message,
      });
      showToast({
        title: 'تغییر رمز عبور انجام شد',
        description: result.message,
        type: 'success',
      });
    } finally {
      setPwLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="پروفایل عضو"
        subtitle="مشاهده و ویرایش اطلاعات شخصی مجاز، اطلاعات غیرقابل‌تغییر حامی شبکه و مدیریت امنیت حساب."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Editable Profile Form */}
        <section className="lg:col-span-7 surface-card p-6 space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-[#E3E8F0]">
            <div>
              <h2 className="text-base font-bold text-[#152238]">اطلاعات شخصی و تماس</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                فیلدهای نام کاربری، کد عضویت و ساختار معرف صرفاً خواندنی هستند.
              </p>
            </div>
            <StatusBadge status={profile.accountStatus} />
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4" noValidate>
            {profileFeedback && (
              <AuthAlert
                variant={profileFeedback.variant}
                title={profileFeedback.title}
                message={profileFeedback.message}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput
                id="profile-phone"
                label="شماره موبایل (غیرقابل ویرایش)"
                dir="ltr"
                value={profile.phone || ''}
                disabled
              />
              <FormInput
                id="profile-memberCode"
                label="کد عضویت / معرف"
                dir="ltr"
                value={profile.memberCode || ''}
                disabled
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput
                id="profile-firstName"
                name="first_name"
                label="نام"
                required
                value={profileForm.firstName}
                onChange={(e) => {
                  setProfileForm((p) => ({ ...p, firstName: e.target.value }));
                  if (profileErrors.firstName) {
                    setProfileErrors((prev) => ({ ...prev, firstName: undefined }));
                  }
                  if (profileFeedback) setProfileFeedback(null);
                }}
                error={profileErrors.firstName}
                disabled={profileLoading}
              />
              <FormInput
                id="profile-lastName"
                name="last_name"
                label="نام خانوادگی"
                required
                value={profileForm.lastName}
                onChange={(e) => {
                  setProfileForm((p) => ({ ...p, lastName: e.target.value }));
                  if (profileErrors.lastName) {
                    setProfileErrors((prev) => ({ ...prev, lastName: undefined }));
                  }
                  if (profileFeedback) setProfileFeedback(null);
                }}
                error={profileErrors.lastName}
                disabled={profileLoading}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput
                id="profile-email"
                name="email"
                label="ایمیل"
                type="email"
                dir="ltr"
                placeholder="name@example.com"
                value={profileForm.email}
                onChange={(e) => {
                  setProfileForm((p) => ({ ...p, email: e.target.value }));
                  if (profileErrors.email) {
                    setProfileErrors((prev) => ({ ...prev, email: undefined }));
                  }
                  if (profileFeedback) setProfileFeedback(null);
                }}
                error={profileErrors.email}
                disabled={profileLoading}
              />
              <FormInput
                id="profile-city"
                name="city"
                label="شهر"
                value={profileForm.city}
                onChange={(e) => {
                  setProfileForm((p) => ({ ...p, city: e.target.value }));
                  if (profileErrors.city) {
                    setProfileErrors((prev) => ({ ...prev, city: undefined }));
                  }
                  if (profileFeedback) setProfileFeedback(null);
                }}
                error={profileErrors.city}
                disabled={profileLoading}
              />
            </div>

            <FormInput
              id="profile-iban"
              name="iban"
              label="شماره شبا (IBAN)"
              dir="ltr"
              maxLength={32}
              placeholder="IR000000000000000000000000"
              hint="۲۶ کاراکتر با پیشوند IR و ۲۴ رقم — برای ثبت درخواست برداشت وجه استفاده می‌شود."
              value={profileForm.iban}
              onChange={(e) => {
                setProfileForm((p) => ({ ...p, iban: e.target.value }));
                if (profileErrors.iban) {
                  setProfileErrors((prev) => ({ ...prev, iban: undefined }));
                }
                if (profileFeedback) setProfileFeedback(null);
              }}
              error={profileErrors.iban}
              disabled={profileLoading}
            />

            <FormTextarea
              id="profile-address"
              name="address"
              label="نشانی محل سکونت"
              rows={2}
              value={profileForm.address}
              onChange={(e) => {
                setProfileForm((p) => ({ ...p, address: e.target.value }));
                if (profileErrors.address) {
                  setProfileErrors((prev) => ({ ...prev, address: undefined }));
                }
                if (profileFeedback) setProfileFeedback(null);
              }}
              error={profileErrors.address}
              disabled={profileLoading}
            />

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={profileLoading}
                className="h-10.5 px-6 rounded-xl bg-gradient-to-l from-[#3867E8] to-[#2c55cc] hover:from-[#2f5cd9] hover:to-[#244ab8] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-[0_6px_16px_-6px_rgba(56,103,232,0.6)] transition-all"
              >
                {profileLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Save className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{profileLoading ? 'در حال ذخیره...' : 'به‌روزرسانی پروفایل'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Side Column: Account & Sponsor Read-Only + Change Password */}
        <div className="lg:col-span-5 space-y-6">
          {/* Read-Only Account & Sponsor Card */}
          <section className="surface-card overflow-hidden">
            <div className="relative overflow-hidden p-5 bg-gradient-to-l from-[#172640] to-[#122038] text-white flex items-center gap-3.5">
              <div aria-hidden="true" className="pointer-events-none absolute -top-12 -start-10 w-36 h-36 rounded-full bg-[#19A995]/22 blur-2xl" />
              <div className="relative z-10 w-12 h-12 rounded-xl bg-gradient-to-br from-[#3867E8] to-[#19A995] text-white font-bold text-lg flex items-center justify-center shrink-0 shadow-md">
                {(profile.fullName || 'ع').slice(0, 1)}
              </div>
              <div className="relative z-10 min-w-0">
                <p className="text-base font-bold text-white truncate">{profile.fullName || '—'}</p>
                <p className="text-xs text-[#B7C6DC] mt-0.5 flex items-center gap-1.5">
                  <span>{profileMetaLoading ? 'در حال دریافت...' : profile.currentRank || 'بدون رتبه'}</span>
                  <span className="text-white/30">•</span>
                  <span className="font-numeric text-[#5CEAD5]" dir="ltr">{profile.memberCode || '—'}</span>
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-[#E3E8F0]">
                <UserCheck className="w-4 h-4 text-[#19A995]" />
                <h2 className="text-sm font-bold text-[#152238]">اطلاعات عضویت و حامی مستقیم (فقط خواندنی)</h2>
              </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between py-1.5 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">تاریخ عضویت</span>
                <span className="font-numeric font-medium text-[#182230]">{profile.registrationDate || '—'}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">رتبه فعلی</span>
                <span className="font-medium text-[#3867E8]">
                  {profileMetaLoading ? 'در حال دریافت...' : profile.currentRank || 'بدون رتبه'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">نام حامی مستقیم (Sponsor)</span>
                <span className="font-semibold text-[#182230]">
                  {profileMetaLoading
                    ? 'در حال دریافت...'
                    : profile.sponsor?.fullName || 'بدون حامی مستقیم (عضو ریشه)'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#E3E8F0]">
                <span className="text-[#64748B]">کد عضویت حامی</span>
                <span className="font-numeric text-[#182230]" dir="ltr">
                  {profile.sponsor?.memberCode || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-[#64748B]">رتبه حامی</span>
                <span className="text-[#182230]">
                  {profile.sponsor ? profile.sponsor.rank || 'بدون رتبه' : '—'}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] flex items-start gap-2.5 text-xs text-[#64748B] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#19A995] shrink-0 mt-0.5" />
              <span>
                اطلاعات حامی و جایگاه عضو در سلسله‌مراتب شبکه ثابت است و از طریق پنل عضو قابل تغییر نیست.
              </span>
            </div>
            </div>
          </section>

          {/* Change Password Form */}
          <section className="surface-card p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#E3E8F0]">
              <Lock className="w-4 h-4 text-[#3867E8]" />
              <h2 className="text-sm font-semibold text-[#182230]">تغییر رمز عبور</h2>
            </div>

            <form onSubmit={handlePasswordSave} className="space-y-4" noValidate>
              {pwFeedback && (
                <AuthAlert
                  variant={pwFeedback.variant}
                  title={pwFeedback.title}
                  message={pwFeedback.message}
                />
              )}

              <FormInput
                id="pw-current"
                label="رمز عبور فعلی"
                required
                dir="ltr"
                autoComplete="current-password"
                type={showPasswords.current ? 'text' : 'password'}
                value={pwForm.currentPassword}
                onChange={(e) => {
                  setPwForm((p) => ({ ...p, currentPassword: e.target.value }));
                  if (pwErrors.currentPassword) setPwErrors((prev) => ({ ...prev, currentPassword: undefined }));
                  if (pwFeedback) setPwFeedback(null);
                }}
                error={pwErrors.currentPassword}
                disabled={pwLoading}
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
                autoComplete="new-password"
                type={showPasswords.next ? 'text' : 'password'}
                value={pwForm.newPassword}
                onChange={(e) => {
                  setPwForm((p) => ({ ...p, newPassword: e.target.value }));
                  if (pwErrors.newPassword) setPwErrors((prev) => ({ ...prev, newPassword: undefined }));
                  if (pwFeedback) setPwFeedback(null);
                }}
                error={pwErrors.newPassword}
                disabled={pwLoading}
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
                autoComplete="new-password"
                type={showPasswords.confirm ? 'text' : 'password'}
                value={pwForm.confirmPassword}
                onChange={(e) => {
                  setPwForm((p) => ({ ...p, confirmPassword: e.target.value }));
                  if (pwErrors.confirmPassword) setPwErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                  if (pwFeedback) setPwFeedback(null);
                }}
                error={pwErrors.confirmPassword}
                disabled={pwLoading}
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
                disabled={pwLoading}
                className="w-full h-10.5 rounded-xl bg-gradient-to-l from-[#152238] to-[#1e3152] hover:from-[#1e3152] hover:to-[#27406b] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(21,34,56,0.45)] transition-all"
              >
                {pwLoading && <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />}
                <span>{pwLoading ? 'در حال ذخیره رمز عبور...' : 'ذخیره رمز عبور جدید'}</span>
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
