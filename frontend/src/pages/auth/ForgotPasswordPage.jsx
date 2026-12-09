import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, KeyRound } from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout.jsx';
import { FormInput } from '../../components/forms/FormControls.jsx';
import { AuthAlert, AuthSubmitButton } from '../../components/auth/AuthFormElements.jsx';
import { validateForgotPasswordForm } from '../../utils/authValidators.js';
import { authService } from '../../services/authService.js';

export default function ForgotPasswordPage() {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [submittedResult, setSubmittedResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateForgotPasswordForm({ phone });
    if (validationErrors.phone) {
      setError(validationErrors.phone);
      return;
    }

    setError('');
    setLoading(true);
    try {
      const result = await authService.requestPasswordRecovery({ phone });
      setSubmittedResult(result);
    } finally {
      setLoading(false);
    }
  };

  if (submittedResult) {
    return (
      <AuthLayout variant="centered">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#159B76]/10 border border-[#159B76]/25 flex items-center justify-center text-[#159B76]">
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#182230]">درخواست بازیابی ثبت شد</h1>
          <p className="mt-2 text-sm text-[#64748B] leading-relaxed">
            {submittedResult.message}
          </p>
        </div>

        <div className="mt-5 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] px-4 py-3 flex items-center justify-between text-xs sm:text-sm">
          <span className="text-[#64748B]">شماره موبایل واردشده</span>
          <span dir="ltr" className="font-numeric font-semibold text-[#182230]">
            {submittedResult.maskedPhone}
          </span>
        </div>

        <AuthAlert
          variant="info"
          className="mt-4"
          message="پیامک یا لینک بازیابی به روش ارتباطی ثبت‌شده در حساب کاربری ارسال می‌شود. در صورت عدم دریافت، پس از چند دقیقه مجدداً تلاش کنید."
        />

        <div className="mt-6 space-y-2.5">
          <Link
            to="/reset-password"
            className="w-full h-10 sm:h-11 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ادامه به صفحه تنظیم رمز عبور جدید</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setSubmittedResult(null);
              setPhone('');
            }}
            className="w-full h-10 px-4 rounded-lg border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] text-sm font-medium text-[#182230] transition-colors whitespace-nowrap"
          >
            ارسال مجدد با شماره موبایل دیگر
          </button>

          <div className="pt-2 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#3867E8] hover:text-[#2c55cc] hover:underline"
            >
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>بازگشت به صفحه ورود</span>
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      variant="centered"
      title="بازیابی رمز عبور"
      description="شماره موبایل ثبت‌شده در حساب کاربری خود را وارد کنید. دستورالعمل بازیابی رمز عبور به روش ارتباطی ثبت‌شده شما ارسال خواهد شد."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormInput
          id="forgot-phone"
          name="phone"
          label="شماره موبایل ثبت‌شده"
          required
          dir="ltr"
          inputMode="tel"
          autoComplete="tel"
          placeholder="09123487612"
          hint="شماره موبایل ۱۱ رقمی ثبت‌شده در پروفایل کاربری خود را با پیشوند 09 وارد کنید."
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            if (error) setError('');
          }}
          error={error}
          disabled={loading}
        />

        <div className="pt-1">
          <AuthSubmitButton loading={loading} loadingLabel="در حال ارسال درخواست...">
            ارسال دستورالعمل بازیابی
          </AuthSubmitButton>
        </div>

        <div className="pt-3 border-t border-[#E3E8F0] text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#3867E8] transition-colors"
          >
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>بازگشت به صفحه ورود</span>
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
}
