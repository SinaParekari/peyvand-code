import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, UserPlus } from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout.jsx';
import { FormCheckbox, FormInput } from '../../components/forms/FormControls.jsx';
import {
  AuthAlert,
  AuthSubmitButton,
  PasswordInput,
} from '../../components/auth/AuthFormElements.jsx';
import { validateLoginForm } from '../../utils/authValidators.js';
import { authService } from '../../services/authService.js';
import { useMemberApp } from '../../context/MemberAppContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

export default function LoginPage() {
  const navigate = useNavigate();
  const { applyAuthenticatedUser } = useMemberApp();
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
          if (result.fieldErrors && Object.keys(result.fieldErrors).length > 0) {
            setErrors(result.fieldErrors);
          }
          setSubmitAlert({
            variant: 'error',
            title: 'خطا در ورود به سامانه',
            message: result.message,
          });
        }
        return;
      }

      applyAuthenticatedUser(result.user);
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

  return (
    <AuthLayout
      variant="split"
      title="ورود به حساب کاربری"
      description="برای ورود به پنل رسمی پیوند، شماره موبایل ثبت‌شده و رمز عبور خود را وارد کنید."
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
          name="phone_number"
          label="شماره موبایل"
          required
          dir="ltr"
          inputMode="tel"
          autoComplete="tel"
          placeholder="09123487612"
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
