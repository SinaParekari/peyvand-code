import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Link2, Loader2, Lock, UserCheck } from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout.jsx';
import { FormInput } from '../../components/forms/FormControls.jsx';
import {
  AuthAlert,
  AuthSubmitButton,
  PasswordInput,
  PasswordRequirementsList,
} from '../../components/auth/AuthFormElements.jsx';
import {
  extractReferralCodeFromSearch,
  validateMemberRegistrationForm,
} from '../../utils/authValidators.js';
import { authService } from '../../services/authService.js';
import { useToast } from '../../context/ToastContext.jsx';

const LAST_REGISTRATION_STORAGE_KEY = 'peyvand_last_registration';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const urlReferralCode = useMemo(
    () => extractReferralCodeFromSearch(`?${searchParams.toString()}`),
    [searchParams]
  );

  const [values, setValues] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    password: '',
    confirmPassword: '',
    referralCode: urlReferralCode,
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [referralCheck, setReferralCheck] = useState({
    checking: true,
    valid: false,
    referrer: null,
    code: '',
    message: '',
  });

  useEffect(() => {
    let active = true;

    setValues((prev) => ({
      ...prev,
      referralCode: urlReferralCode,
    }));
    setErrors((prev) => {
      if (!prev.referralCode) return prev;
      const next = { ...prev };
      delete next.referralCode;
      return next;
    });
    setSubmitError('');
    setReferralCheck({
      checking: true,
      valid: false,
      referrer: null,
      code: '',
      message: '',
    });

    authService.validateReferralCode(urlReferralCode).then((res) => {
      if (!active) return;
      if (res.ok) {
        setReferralCheck({
          checking: false,
          valid: true,
          referrer: res.referrer,
          code: 'OK',
          message: '',
        });
      } else {
        setReferralCheck({
          checking: false,
          valid: false,
          referrer: null,
          code: res.code,
          message: res.message,
        });
      }
    });

    return () => {
      active = false;
    };
  }, [urlReferralCode]);

  const handleFieldChange = (field) => (e) => {
    const nextValue = e.target.value;
    const nextValues = { ...values, [field]: nextValue };
    setValues(nextValues);
    if (submitError) setSubmitError('');

    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      if (field === 'password' || field === 'confirmPassword') {
        if (nextValues.confirmPassword && nextValues.password !== nextValues.confirmPassword) {
          next.confirmPassword = 'تکرار رمز عبور با رمز عبور مطابقت ندارد.';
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

    if (!referralCheck.valid) {
      setSubmitError(
        referralCheck.message ||
          'برای ثبت‌نام در پیوند باید از لینک دعوت معتبر دارای کد معرف استفاده کنید.'
      );
      return;
    }

    const validationErrors = validateMemberRegistrationForm({
      ...values,
      referralCode: referralCheck.referrer.referralCode,
    });
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const result = await authService.registerMember({
        firstName: values.firstName,
        lastName: values.lastName,
        phone: values.phone,
        password: values.password,
        referralCode: referralCheck.referrer.referralCode,
      });

      if (!result.ok) {
        setSubmitError(result.message);
        return;
      }

      try {
        window.sessionStorage.setItem(
          LAST_REGISTRATION_STORAGE_KEY,
          JSON.stringify(result.registration)
        );
      } catch {
        // Ignore storage restrictions
      }

      showToast({
        title: 'درخواست عضویت ثبت شد',
        description: 'اطلاعات شما دریافت شد و در صف بررسی مدیر قرار گرفت.',
        type: 'success',
      });

      navigate(result.redirectTo, {
        replace: true,
        state: { statusPayload: result.registration },
      });
    } finally {
      setSubmitting(false);
    }
  };

  const invitationTestLinks = (
    <section
      aria-label="لینک‌های دعوت نمونه جهت بررسی فرم ثبت‌نام"
      className="bg-white border border-[#E3E8F0] rounded-xl p-4"
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-[#182230] mb-3">
        <Link2 className="w-3.5 h-3.5 text-[#3867E8] shrink-0" aria-hidden="true" />
        <span>لینک‌های دعوت آزمایشی (شبیه‌سازی فرانت‌اند)</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Link
          to="/register?ref=ABC12345"
          className="px-3 py-2 rounded-lg border border-[#E3E8F0] bg-[#F5F7FB]/60 hover:bg-[#F5F7FB] hover:border-[#3867E8]/40 transition-colors"
        >
          <div className="text-xs font-medium text-[#182230]">دعوت معتبر (سارا محمدی)</div>
          <div dir="ltr" className="text-[11px] font-numeric text-[#64748B] mt-0.5 text-end">
            /register?ref=ABC12345
          </div>
        </Link>
        <Link
          to="/register?ref=INVALID99"
          className="px-3 py-2 rounded-lg border border-[#E3E8F0] bg-[#F5F7FB]/60 hover:bg-[#F5F7FB] hover:border-[#D9534F]/40 transition-colors"
        >
          <div className="text-xs font-medium text-[#182230]">کد معرف نامعتبر</div>
          <div dir="ltr" className="text-[11px] font-numeric text-[#64748B] mt-0.5 text-end">
            /register?ref=INVALID99
          </div>
        </Link>
      </div>
    </section>
  );

  const formDisabled = submitting || referralCheck.checking || !referralCheck.valid;

  return (
    <AuthLayout
      variant="split"
      title="ثبت‌نام عضو جدید"
      description="فرم عضویت رسمی شبکه پیوند از طریق لینک دعوت اختصاصی معرف شما تکمیل می‌شود."
      footerNote={invitationTestLinks}
    >
      {/* Referring Member Verification Banner */}
      <div className="mb-5">
        {referralCheck.checking ? (
          <div className="rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] px-3.5 py-3 flex items-center gap-2.5 text-xs text-[#64748B]">
            <Loader2 className="w-4 h-4 animate-spin text-[#3867E8] shrink-0" aria-hidden="true" />
            <span>در حال بررسی اعتبار کد معرف موجود در لینک دعوت...</span>
          </div>
        ) : referralCheck.valid && referralCheck.referrer ? (
          <div
            role="status"
            className="rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] px-3.5 py-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#159B76]/10 border border-[#159B76]/20 flex items-center justify-center text-[#159B76] shrink-0">
                <UserCheck className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-[#64748B]">دعوت‌شده توسط معرف رسمی پیوند</p>
                <p className="text-sm font-semibold text-[#182230] truncate mt-0.5">
                  {referralCheck.referrer.fullName}
                  {referralCheck.referrer.city ? (
                    <span className="font-normal text-xs text-[#64748B]">
                      {' '}
                      · {referralCheck.referrer.city}
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#159B76] shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>معتبر</span>
            </div>
          </div>
        ) : (
          <AuthAlert
            variant={referralCheck.code === 'REFERRAL_MISSING' ? 'warning' : 'error'}
            title={
              referralCheck.code === 'REFERRAL_MISSING'
                ? 'لینک دعوت معتبر الزامی است'
                : 'کد معرف معتبر نیست'
            }
            message={referralCheck.message}
          />
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {submitError && <AuthAlert variant="error" title="خطا در ثبت درخواست" message={submitError} />}

        {/* 1 & 2. First Name & Last Name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormInput
            id="register-first-name"
            name="first_name"
            label="نام"
            required
            autoComplete="given-name"
            placeholder="مثلاً: آرمان"
            value={values.firstName}
            onChange={handleFieldChange('firstName')}
            error={errors.firstName}
            disabled={formDisabled}
          />
          <FormInput
            id="register-last-name"
            name="last_name"
            label="نام خانوادگی"
            required
            autoComplete="family-name"
            placeholder="مثلاً: نوری"
            value={values.lastName}
            onChange={handleFieldChange('lastName')}
            error={errors.lastName}
            disabled={formDisabled}
          />
        </div>

        {/* 3. Phone Number */}
        <FormInput
          id="register-phone"
          name="phone_number"
          label="شماره موبایل"
          required
          dir="ltr"
          inputMode="tel"
          autoComplete="tel"
          placeholder="09123487612"
          value={values.phone}
          onChange={handleFieldChange('phone')}
          error={errors.phone}
          disabled={formDisabled}
        />

        {/* 4. Password */}
        <PasswordInput
          id="register-password"
          name="password"
          label="رمز عبور"
          required
          autoComplete="new-password"
          placeholder="حداقل ۸ کاراکتر شامل حرف و عدد"
          value={values.password}
          onChange={handleFieldChange('password')}
          error={errors.password}
          disabled={formDisabled}
        />

        <PasswordRequirementsList password={values.password} />

        {/* 5. Confirm Password */}
        <PasswordInput
          id="register-confirm-password"
          name="confirm_password"
          label="تکرار رمز عبور"
          required
          autoComplete="new-password"
          placeholder="رمز عبور را مجدداً وارد کنید"
          value={values.confirmPassword}
          onChange={handleFieldChange('confirmPassword')}
          error={errors.confirmPassword}
          disabled={formDisabled}
        />

        {/* 6. Referral Code (extracted from URL, locked when validated) */}
        <div>
          <label
            htmlFor="register-referral-code"
            className="block text-sm font-medium text-[#182230] mb-1.5"
          >
            کد معرف
            <span className="text-[#D9534F] ms-1">*</span>
          </label>
          <div className="relative" dir="ltr">
            <input
              id="register-referral-code"
              name="referral_code"
              type="text"
              readOnly
              aria-readonly="true"
              value={values.referralCode || ''}
              placeholder="از لینک دعوت استخراج می‌شود"
              className="w-full h-10 ps-3.5 pe-10 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] text-sm font-numeric font-medium text-[#182230] placeholder:text-[#94A3B8] cursor-not-allowed focus:outline-none"
            />
            <span
              className="absolute inset-y-0 end-0 px-3 flex items-center text-[#64748B]"
              title="کد معرف قفل شده است"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          {errors.referralCode ? (
            <p role="alert" className="mt-1 text-xs text-[#D9534F]">
              {errors.referralCode}
            </p>
          ) : (
            <p className="mt-1 text-xs text-[#64748B]">
              {referralCheck.valid
                ? 'این کد به‌صورت خودکار از لینک دعوت معتبر استخراج شده و قابل ویرایش نیست.'
                : 'کد معرف تنها از طریق لینک دعوت رسمی پیوند دریافت می‌شود.'}
            </p>
          )}
        </div>

        <div className="pt-2">
          <AuthSubmitButton
            loading={submitting}
            loadingLabel="در حال ثبت درخواست عضویت..."
            disabled={formDisabled}
          >
            <span>ثبت درخواست عضویت</span>
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          </AuthSubmitButton>
          <p className="mt-2.5 text-[11px] text-[#64748B] leading-relaxed text-center">
            نام کاربری شما پس از ثبت درخواست به‌صورت خودکار توسط سامانه ایجاد می‌شود.
          </p>
        </div>

        <div className="pt-3 border-t border-[#E3E8F0] text-center text-sm text-[#64748B]">
          <span>قبلاً عضو شده‌اید؟ </span>
          <Link
            to="/login"
            className="font-medium text-[#3867E8] hover:text-[#2c55cc] hover:underline"
          >
            ورود به سامانه
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
}
