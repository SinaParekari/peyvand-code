import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, LogIn } from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout.jsx';
import {
  AuthAlert,
  AuthSubmitButton,
  PasswordInput,
  PasswordRequirementsList,
} from '../../components/auth/AuthFormElements.jsx';
import { validateResetPasswordForm } from '../../utils/authValidators.js';
import { authService } from '../../services/authService.js';

export default function ResetPasswordPage() {
  const [values, setValues] = useState({
    newPassword: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const handleChange = (field) => (e) => {
    const nextValue = e.target.value;
    const nextValues = { ...values, [field]: nextValue };
    setValues(nextValues);
    setSubmitError('');

    setErrors((prev) => {
      const next = { ...prev };
      if (field === 'newPassword') {
        delete next.newPassword;
        if (nextValues.confirmPassword && nextValues.confirmPassword !== nextValue) {
          next.confirmPassword = 'تکرار رمز عبور با رمز عبور جدید مطابقت ندارد.';
        } else {
          delete next.confirmPassword;
        }
      } else if (field === 'confirmPassword') {
        if (nextValue && nextValues.newPassword !== nextValue) {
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
    setSubmitError('');

    const validationErrors = validateResetPasswordForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setLoading(true);
    try {
      const result = await authService.resetPassword({
        newPassword: values.newPassword,
      });
      if (!result.ok) {
        setSubmitError(result.message);
        return;
      }
      setSuccessMessage(result.message);
    } finally {
      setLoading(false);
    }
  };

  if (successMessage) {
    return (
      <AuthLayout variant="centered">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#159B76]/10 border border-[#159B76]/25 flex items-center justify-center text-[#159B76]">
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#182230]">رمز عبور با موفقیت بازنشانی شد</h1>
          <p className="mt-2 text-sm text-[#64748B] leading-relaxed">{successMessage}</p>
        </div>

        <div className="mt-6">
          <Link
            to="/login"
            className="w-full h-10 sm:h-11 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ورود با رمز عبور جدید</span>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      variant="centered"
      title="تنظیم رمز عبور جدید"
      description="رمز عبور جدید حساب کاربری خود را مطابق با الزامات امنیتی زیر وارد و تأیید کنید."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {submitError && <AuthAlert variant="error" message={submitError} />}

        <PasswordInput
          id="reset-new-password"
          name="newPassword"
          label="رمز عبور جدید"
          required
          autoComplete="new-password"
          placeholder="حداقل ۸ کاراکتر شامل حرف و عدد"
          value={values.newPassword}
          onChange={handleChange('newPassword')}
          error={errors.newPassword}
          disabled={loading}
        />

        <PasswordRequirementsList password={values.newPassword} />

        <PasswordInput
          id="reset-confirm-password"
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

        <div className="pt-2">
          <AuthSubmitButton loading={loading} loadingLabel="در حال بازنشانی رمز عبور...">
            بازنشانی رمز عبور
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
