import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, KeyRound, UserPlus } from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout.jsx';
import { FormCheckbox, FormInput } from '../../components/forms/FormControls.jsx';
import {
  AuthAlert,
  AuthSubmitButton,
  PasswordInput,
} from '../../components/auth/AuthFormElements.jsx';
import { validateLoginForm } from '../../utils/authValidators.js';
import { DEMO_AUTH_ACCOUNTS, authService } from '../../services/authService.js';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

export default function LoginPage() {
  const navigate = useNavigate();
  const { setLoggedOut } = useMemberApp();
  const { showToast } = useToast();

  const [values, setValues] = useState({
    identifier: '',
    password: '',
    rememberMe: true,
  });
  const [errors, setErrors] = useState({});
  const [submitAlert, setSubmitAlert] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleFieldChange = (field) => (e) => {
    const nextValue = field === 'rememberMe' ? e.target.checked : e.target.value;
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (submitAlert) {
      setSubmitAlert(null);
    }
  };

  const handleQuickFill = (account) => {
    setValues((prev) => ({
      ...prev,
      identifier: account.username,
      password: account.password,
    }));
    setErrors({});
    setSubmitAlert(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitAlert(null);

    const validationErrors = validateLoginForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setLoading(true);
    try {
      const result = await authService.login({
        identifier: values.identifier,
        password: values.password,
        rememberMe: values.rememberMe,
      });

      if (!result.ok) {
        if (result.statusPayload) {
          const isDanger =
            result.code === 'APPROVAL_REJECTED' || result.code === 'MEMBERSHIP_SUSPENDED';
          const titleMap = {
            APPROVAL_PENDING: 'درخواست عضویت در انتظار تأیید (PENDING)',
            APPROVAL_REJECTED: 'درخواست عضویت رد شده است (REJECTED)',
            MEMBERSHIP_INACTIVE: 'عضویت غیرفعال است (INACTIVE)',
            MEMBERSHIP_SUSPENDED: 'حساب عضویت تعلیق شده است (SUSPENDED)',
          };
          setSubmitAlert({
            variant: isDanger ? 'error' : 'warning',
            title: titleMap[result.code] || 'امکان ورود به داشبورد وجود ندارد',
            message: result.message,
            statusPayload: result.statusPayload,
          });
        } else {
          setSubmitAlert({
            variant: 'error',
            title: 'خطا در ورود به سامانه',
            message: result.message,
          });
        }
        return;
      }

      setLoggedOut(false);
      showToast({
        title: `خوش آمدید، ${result.user.fullName}`,
        description:
          result.redirectTo === '/staff/dashboard'
            ? 'هدایت به داشبورد کارکنان بر اساس نقش کاربری انجام شد.'
            : 'ورود به پنل اعضای پیوند با موفقیت انجام شد.',
        type: 'success',
      });

      navigate(result.redirectTo, {
        replace: true,
        state: { authUser: result.user },
      });
    } finally {
      setLoading(false);
    }
  };

  const demoAccountsNote = (
    <section
      aria-label="حساب‌های آزمایشی جهت بررسی مسیر نقش‌ها"
      className="bg-white border border-[#E3E8F0] rounded-xl p-4"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#182230]">
          <KeyRound className="w-3.5 h-3.5 text-[#3867E8] shrink-0" aria-hidden="true" />
          <span>حساب‌های نمونه جهت تست نقش‌ها و وضعیت‌ها</span>
        </div>
        <span dir="ltr" className="text-[11px] font-numeric text-[#64748B] shrink-0">
          Pass: Password123
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {DEMO_AUTH_ACCOUNTS.map((acc) => (
          <button
            key={acc.id}
            type="button"
            disabled={loading}
            onClick={() => handleQuickFill(acc)}
            className="text-start px-3 py-2 rounded-lg border border-[#E3E8F0] bg-[#F5F7FB]/60 hover:bg-[#F5F7FB] hover:border-[#3867E8]/40 transition-colors disabled:opacity-60"
          >
            <div className="text-xs font-medium text-[#182230] leading-snug">
              {acc.roleShortLabel}
            </div>
            <div dir="ltr" className="text-[11px] font-numeric text-[#64748B] mt-0.5 text-end">
              {acc.username}
            </div>
          </button>
        ))}
      </div>
      <div className="mt-3 pt-3 border-t border-[#E3E8F0] flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[#64748B]">تست سریع ثبت‌نام عضو:</span>
        <div className="flex items-center gap-3 font-numeric" dir="ltr">
          <Link to="/register" className="font-medium text-[#3867E8] hover:text-[#2c55cc] hover:underline">
            /register
          </Link>
          <span className="text-[#CBD5E1]">·</span>
          <Link
            to="/register?ref=ABC12345"
            className="font-medium text-[#3867E8] hover:text-[#2c55cc] hover:underline"
          >
            /register?ref=ABC12345
          </Link>
        </div>
      </div>
    </section>
  );

  return (
    <AuthLayout
      variant="split"
      title="ورود به حساب کاربری"
      description="برای ورود به پنل رسمی پیوند، نام کاربری یا شماره موبایل ثبت‌شده و رمز عبور خود را وارد کنید."
      footerNote={demoAccountsNote}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {submitAlert && (
          <div className="space-y-2">
            <AuthAlert
              variant={submitAlert.variant}
              title={submitAlert.title}
              message={submitAlert.message}
            />
            {submitAlert.statusPayload && (
              <div className="flex justify-end">
                <Link
                  to="/registration/pending"
                  state={{ statusPayload: submitAlert.statusPayload }}
                  className="text-xs font-medium text-[#3867E8] hover:text-[#2c55cc] hover:underline"
                >
                  مشاهده جزئیات وضعیت حساب
                </Link>
              </div>
            )}
          </div>
        )}

        <FormInput
          id="login-identifier"
          name="identifier"
          label="نام کاربری یا شماره موبایل"
          required
          dir="ltr"
          autoComplete="username"
          placeholder="sara.mohammadi / 09123487612"
          value={values.identifier}
          onChange={handleFieldChange('identifier')}
          error={errors.identifier}
          disabled={loading}
        />

        <PasswordInput
          id="login-password"
          name="password"
          label="رمز عبور"
          required
          autoComplete="current-password"
          placeholder="رمز عبور خود را وارد کنید"
          value={values.password}
          onChange={handleFieldChange('password')}
          error={errors.password}
          disabled={loading}
        />

        <div className="flex items-center justify-between gap-3 pt-0.5">
          <FormCheckbox
            id="login-remember"
            label="مرا به خاطر بسپار"
            checked={values.rememberMe}
            onChange={handleFieldChange('rememberMe')}
          />
          <Link
            to="/forgot-password"
            className="text-xs sm:text-sm font-medium text-[#3867E8] hover:text-[#2c55cc] hover:underline whitespace-nowrap shrink-0"
          >
            فراموشی رمز عبور؟
          </Link>
        </div>

        <div className="pt-2">
          <AuthSubmitButton loading={loading} loadingLabel="در حال ورود به سامانه...">
            <span>ورود به سامانه</span>
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          </AuthSubmitButton>
        </div>

        <div className="pt-5 mt-5 border-t border-[#E3E8F0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#182230]">حساب کاربری ندارید؟</p>
            <p className="text-xs text-[#64748B] mt-0.5">
              بدون نیاز به کد معرف می‌توانید عضو جدید بسازید.
            </p>
          </div>
          <Link
            to="/register"
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#E3E8F0] bg-[#F5F7FB] hover:bg-white hover:border-[#3867E8] text-xs sm:text-sm font-medium text-[#3867E8] hover:text-[#2c55cc] transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ایجاد حساب کاربری</span>
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
}
