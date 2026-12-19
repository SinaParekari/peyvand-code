import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import {
  AuthAlert,
  AuthSubmitButton,
  PasswordInput,
  PasswordRequirementsList,
} from '../../components/auth/AuthFormElements.jsx';
import { validateAuthenticatedPasswordChange } from '../../utils/authValidators.js';
import { authService } from '../../services/authService.js';
import { useToast } from '../../context/ToastContext.jsx';

const SECURITY_RECOMMENDATIONS = [
  'از رمز عبور یکتا استفاده کنید که در سرویس‌های دیگر به کار نرفته باشد.',
  'ترکیبی از حروف بزرگ و کوچک انگلیسی به همراه اعداد انتخاب کنید.',
  'اطلاعات ورود خود را در اختیار افراد دیگر یا مشتریان قرار ندهید.',
];

export default function ChangePasswordPage() {
  const { showToast } = useToast();
  const [values, setValues] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleChange = (field) => (e) => {
    const nextValue = e.target.value;
    const nextValues = { ...values, [field]: nextValue };
    setValues(nextValues);
    if (feedback) setFeedback(null);

    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      if (field === 'newPassword' || field === 'confirmPassword') {
        if (nextValues.confirmPassword && nextValues.newPassword !== nextValues.confirmPassword) {
          next.confirmPassword = 'تکرار رمز عبور با رمز عبور جدید مطابقت ندارد.';
        } else {
          delete next.confirmPassword;
        }
      }
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);

    const validationErrors = validateAuthenticatedPasswordChange(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setLoading(true);
    try {
      const result = await authService.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword,
      });

      if (!result.ok) {
        if (result.fieldErrors && Object.keys(result.fieldErrors).length > 0) {
          setErrors(result.fieldErrors);
        }
        setFeedback({
          variant: 'error',
          title: 'تغییر رمز عبور انجام نشد',
          message: result.message,
        });
        return;
      }

      setValues({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      });
      setFeedback({
        variant: 'success',
        title: 'رمز عبور با موفقیت به‌روزرسانی شد',
        message: result.message,
      });
      showToast({
        title: 'تغییر رمز عبور ثبت شد',
        description: 'رمز عبور جدید شما با موفقیت ذخیره شد.',
        type: 'success',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="تغییر رمز عبور"
        subtitle="برای افزایش امنیت حساب کاربری، رمز عبور فعلی را تأیید کرده و رمز عبور جدید تعیین کنید."
        actions={
          <Link
            to="/profile"
            className="h-10 px-4 rounded-lg border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] text-sm font-medium text-[#182230] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>بازگشت به پروفایل</span>
          </Link>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-[#E3E8F0] rounded-xl p-6">
          <div className="flex items-center gap-3 pb-4 mb-5 border-b border-[#E3E8F0]">
            <div className="w-9 h-9 rounded-lg bg-[#152238]/5 border border-[#E3E8F0] flex items-center justify-center text-[#152238] shrink-0">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#182230]">به‌روزرسانی رمز عبور حساب</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                تمام فیلدهای ستاره‌دار برای ثبت تغییر رمز عبور الزامی هستند.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {feedback && (
              <AuthAlert
                variant={feedback.variant}
                title={feedback.title}
                message={feedback.message}
              />
            )}

            <PasswordInput
              id="change-current-password"
              name="currentPassword"
              label="رمز عبور فعلی"
              required
              autoComplete="current-password"
              placeholder="رمز عبور فعلی خود را وارد کنید"
              value={values.currentPassword}
              onChange={handleChange('currentPassword')}
              error={errors.currentPassword}
              disabled={loading}
            />

            <PasswordInput
              id="change-new-password"
              name="newPassword"
              label="رمز عبور جدید"
              required
              autoComplete="new-password"
              placeholder="رمز عبور جدید خود را وارد کنید"
              value={values.newPassword}
              onChange={handleChange('newPassword')}
              error={errors.newPassword}
              disabled={loading}
            />

            <PasswordRequirementsList password={values.newPassword} />

            <PasswordInput
              id="change-confirm-password"
              name="confirmPassword"
              label="تکرار رمز عبور جدید"
              required
              autoComplete="new-password"
              placeholder="رمز عبور جدید را مجدداً وارد کنید"
              value={values.confirmPassword}
              onChange={handleChange('confirmPassword')}
              error={errors.confirmPassword}
              disabled={loading}
            />

            <div className="pt-3 border-t border-[#E3E8F0] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
              <Link
                to="/profile"
                className="h-10 sm:h-11 px-4 rounded-lg border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] text-sm font-medium text-[#182230] inline-flex items-center justify-center transition-colors whitespace-nowrap"
              >
                انصراف
              </Link>
              <AuthSubmitButton
                loading={loading}
                loadingLabel="در حال ذخیره تغییرات..."
                className="sm:w-auto sm:min-w-[168px]"
              >
                ذخیره تغییرات
              </AuthSubmitButton>
            </div>
          </form>
        </section>

        <aside className="lg:col-span-5 bg-white border border-[#E3E8F0] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#19A995]/10 flex items-center justify-center text-[#19A995] shrink-0">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#182230]">توصیه‌های امنیتی حساب</h2>
              <p className="text-xs text-[#64748B]">استاندارد حفاظت از دسترسی اعضای پیوند</p>
            </div>
          </div>

          <ul className="space-y-2.5 text-xs sm:text-sm text-[#64748B] leading-relaxed list-disc ps-5">
            {SECURITY_RECOMMENDATIONS.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>

          <div className="pt-4 border-t border-[#E3E8F0]">
            <p className="text-xs text-[#64748B] leading-relaxed">
              رمز عبور فعلی خود را به خاطر نمی‌آورید؟ می‌توانید از مسیر بازیابی رمز عبور استفاده کنید.
            </p>
            <Link
              to="/forgot-password"
              className="mt-2 inline-flex items-center text-xs font-medium text-[#3867E8] hover:text-[#2c55cc] hover:underline"
            >
              رفتن به صفحه بازیابی رمز عبور
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
