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

  const [referralCheck, setReferralCheck] = useState(() => ({
    checking: Boolean(urlReferralCode),
    valid: false,
    referrer: null,
    code: '',
    message: '',
  }));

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

    if (!urlReferralCode) {
      setReferralCheck({
        checking: false,
        valid: false,
        referrer: null,
        code: '',
        message: '',
      });
      return () => {
        active = false;
      };
    }

    setReferralCheck({
      checking: true,
      valid: false,
      referrer: null,
      code: '',
      message: '',
    });

    authService.validateReferralCode(urlReferralCode).then((res) => {
      if (!active) return;
      if (res.ok && res.referrer) {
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
          code: res.code || 'REFERRAL_INVALID',
          message: res.message || '',
        });
      }
    });

    return () => {
      active = false;
    };
  }, [urlReferralCode]);

  const handleFieldChange = (field) => (e) => {
    const nextValue =
      field === 'referralCode' ? e.target.value.toUpperCase() : e.target.value;
    const nextValues = { ...values, [field]: nextValue };
    setValues(nextValues);
    if (submitError) setSubmitError('');

    if (field === 'referralCode' && referralCheck.code === 'REFERRAL_INVALID') {
      setReferralCheck({
        checking: false,
        valid: false,
        referrer: null,
        code: '',
        message: '',
      });
    }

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

  const handleClearInvalidReferral = () => {
    setValues((prev) => ({ ...prev, referralCode: '' }));
    setReferralCheck({
      checking: false,
      valid: false,
      referrer: null,
      code: '',
      message: '',
    });
    setSubmitError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const effectiveReferralCode =
      referralCheck.valid && referralCheck.referrer
        ? referralCheck.referrer.referralCode
        : values.referralCode.trim();

    const validationErrors = validateMemberRegistrationForm({
      ...values,
      referralCode: effectiveReferralCode,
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
        referralCode: effectiveReferralCode,
      });

      if (!result.ok) {
        if (result.code === 'REFERRAL_INVALID') {
          setErrors((prev) => ({ ...prev, referralCode: result.message }));
        } else {
          setSubmitError(result.message);
        }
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
      aria-label="حالت‌های نمونه ثبت‌نام عضو"
      className="bg-white border border-[#E3E8F0] rounded-xl p-4"
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-[#182230] mb-3">
        <Link2 className="w-3.5 h-3.5 text-[#3867E8] shrink-0" aria-hidden="true" />
        <span>نمونه‌های تست ثبت‌نام (شبیه‌سازی فرانت‌اند)</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Link
          to="/register"
          className="px-3 py-2 rounded-lg border border-[#E3E8F0] bg-[#F5F7FB]/60 hover:bg-[#F5F7FB] hover:border-[#3867E8]/40 transition-colors"
        >
          <div className="text-xs font-medium text-[#182230]">ثبت‌نام آزاد بدون کد معرف</div>
          <div dir="ltr" className="text-[11px] font-numeric text-[#64748B] mt-0.5 text-end">
            /register
          </div>
        </Link>
        <Link
          to="/register?ref=ABC12345"
          className="px-3 py-2 rounded-lg border border-[#E3E8F0] bg-[#F5F7FB]/60 hover:bg-[#F5F7FB] hover:border-[#3867E8]/40 transition-colors"
        >
          <div className="text-xs font-medium text-[#182230]">لینک دعوت معتبر (سارا محمدی)</div>
          <div dir="ltr" className="text-[11px] font-numeric text-[#64748B] mt-0.5 text-end">
            /register?ref=ABC12345
          </div>
        </Link>
      </div>
    </section>
  );

  const isLockedValidatedReferral = Boolean(referralCheck.valid && referralCheck.referrer);

  return (
    <AuthLayout
      variant="split"
      title="ثبت‌نام عضو جدید"
      description="برای عضویت در شبکه پیوند مشخصات خود را وارد کنید. ثبت‌نام بدون نیاز به کد معرف نیز امکان‌پذیر است."
      footerNote={invitationTestLinks}
    >
      {/* Referring Member Verification Banner (shown only when ?ref= is provided) */}
      {(referralCheck.checking || isLockedValidatedReferral || referralCheck.code === 'REFERRAL_INVALID') && (
        <div className="mb-5">
          {referralCheck.checking ? (
            <div className="rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] px-3.5 py-3 flex items-center gap-2.5 text-xs text-[#64748B]">
              <Loader2 className="w-4 h-4 animate-spin text-[#3867E8] shrink-0" aria-hidden="true" />
              <span>در حال بررسی اعتبار کد معرف موجود در لینک دعوت...</span>
            </div>
          ) : isLockedValidatedReferral ? (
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
            <div className="space-y-2">
              <AuthAlert
                variant="warning"
                title="کد معرف موجود در لینک معتبر نیست"
                message={referralCheck.message}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleClearInvalidReferral}
                  className="text-xs font-medium text-[#3867E8] hover:text-[#2c55cc] hover:underline"
                >
                  حذف کد نامعتبر و ادامه ثبت‌نام بدون کد معرف
                </button>
              </div>
            </div>
          )}
        </div>
      )}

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
            disabled={submitting}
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
            disabled={submitting}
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
          disabled={submitting}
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
          disabled={submitting}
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
          disabled={submitting}
        />

        {/* 6. Referral Code (optional; auto-filled & locked only when validated from URL) */}
        {isLockedValidatedReferral ? (
          <div>
            <label
              htmlFor="register-referral-code"
              className="block text-sm font-medium text-[#182230] mb-1.5"
            >
              کد معرف
            </label>
            <div className="relative" dir="ltr">
              <input
                id="register-referral-code"
                name="referral_code"
                type="text"
                readOnly
                aria-readonly="true"
                value={values.referralCode || ''}
                className="w-full h-10 ps-3.5 pe-10 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] text-sm font-numeric font-medium text-[#182230] cursor-not-allowed focus:outline-none"
              />
              <span
                className="absolute inset-y-0 end-0 px-3 flex items-center text-[#64748B]"
                title="کد معرف قفل شده است"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              این کد از لینک دعوت معتبر استخراج شده و قابل تغییر نیست.
            </p>
          </div>
        ) : (
          <FormInput
            id="register-referral-code"
            name="referral_code"
            label="کد معرف (اختیاری)"
            dir="ltr"
            placeholder="ABC12345"
            hint="در صورت نداشتن کد معرف، نیازی به وارد کردن آن نیست و می‌توانید این بخش را خالی بگذارید."
            value={values.referralCode}
            onChange={handleFieldChange('referralCode')}
            error={errors.referralCode}
            disabled={submitting}
          />
        )}

        <div className="pt-2">
          <AuthSubmitButton loading={submitting} loadingLabel="در حال ثبت درخواست عضویت...">
            <span>ثبت درخواست عضویت</span>
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          </AuthSubmitButton>
          <p className="mt-2.5 text-[11px] text-[#64748B] leading-relaxed text-center">
            نام کاربری شما پس از ثبت درخواست به‌صورت خودکار توسط سامانه ایجاد می‌شود.
          </p>
        </div>

        <div className="pt-4 border-t border-[#E3E8F0] flex flex-wrap items-center justify-center gap-1.5 text-sm text-[#64748B]">
          <span>قبلاً حساب کاربری ساخته‌اید؟</span>
          <Link
            to="/login"
            className="font-semibold text-[#3867E8] hover:text-[#2c55cc] hover:underline whitespace-nowrap"
          >
            ورود به سامانه
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
}
