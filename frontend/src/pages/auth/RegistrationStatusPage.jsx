import React, { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  LogIn,
  ShieldOff,
  XCircle,
} from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout.jsx';
import {
  APPROVAL_STATUS,
  APPROVAL_STATUS_LABELS_FA,
  MEMBERSHIP_STATUS,
  MEMBERSHIP_STATUS_LABELS_FA,
} from '../../utils/authValidators.js';

const LAST_REGISTRATION_STORAGE_KEY = 'peyvand_last_registration';

const PREVIEW_PRESETS = [
  {
    key: 'PENDING',
    label: 'PENDING',
    approvalStatus: APPROVAL_STATUS.PENDING,
    membershipStatus: MEMBERSHIP_STATUS.INACTIVE,
  },
  {
    key: 'APPROVED',
    label: 'APPROVED',
    approvalStatus: APPROVAL_STATUS.APPROVED,
    membershipStatus: MEMBERSHIP_STATUS.ACTIVE,
  },
  {
    key: 'REJECTED',
    label: 'REJECTED',
    approvalStatus: APPROVAL_STATUS.REJECTED,
    membershipStatus: MEMBERSHIP_STATUS.INACTIVE,
    rejectionReason:
      'اطلاعات تماس واردشده با سوابق احراز هویت شبکه تطابق نداشت. لطفاً پس از هماهنگی با معرف خود مجدداً اقدام کنید.',
    reviewedAt: '۱۴۰۵/۰۹/۱۸',
  },
  {
    key: 'INACTIVE',
    label: 'INACTIVE',
    approvalStatus: APPROVAL_STATUS.APPROVED,
    membershipStatus: MEMBERSHIP_STATUS.INACTIVE,
  },
  {
    key: 'SUSPENDED',
    label: 'SUSPENDED',
    approvalStatus: APPROVAL_STATUS.APPROVED,
    membershipStatus: MEMBERSHIP_STATUS.SUSPENDED,
  },
];

function readStoredRegistration() {
  try {
    const raw = window.sessionStorage.getItem(LAST_REGISTRATION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function resolveDisplayState({ approvalStatus, membershipStatus }) {
  if (approvalStatus === APPROVAL_STATUS.PENDING) {
    return APPROVAL_STATUS.PENDING;
  }
  if (approvalStatus === APPROVAL_STATUS.REJECTED) {
    return APPROVAL_STATUS.REJECTED;
  }
  if (membershipStatus === MEMBERSHIP_STATUS.SUSPENDED) {
    return MEMBERSHIP_STATUS.SUSPENDED;
  }
  if (membershipStatus === MEMBERSHIP_STATUS.INACTIVE) {
    return MEMBERSHIP_STATUS.INACTIVE;
  }
  return APPROVAL_STATUS.APPROVED;
}

const STATE_CONFIG = {
  [APPROVAL_STATUS.PENDING]: {
    Icon: Clock,
    iconBoxClass: 'bg-[#E6A23C]/12 border-[#E6A23C]/30 text-[#D97706]',
    title: 'درخواست عضویت در انتظار تأیید است',
    description:
      'ثبت‌نام شما با موفقیت دریافت شد. درخواست عضویت شما توسط تیم مدیریت پیوند بررسی خواهد شد و پس از تأیید، دسترسی ورود به پنل عضو فعال می‌شود.',
    statusBadgeText: `${APPROVAL_STATUS_LABELS_FA.PENDING} (${APPROVAL_STATUS.PENDING})`,
    allowLoginCta: false,
  },
  [APPROVAL_STATUS.APPROVED]: {
    Icon: CheckCircle2,
    iconBoxClass: 'bg-[#159B76]/10 border-[#159B76]/25 text-[#159B76]',
    title: 'عضویت شما با موفقیت تأیید شد',
    description:
      'حساب کاربری عضویت شما در سامانه پیوند تأیید و فعال شده است. اکنون می‌توانید وارد پنل اعضای پیوند شوید.',
    statusBadgeText: `${APPROVAL_STATUS_LABELS_FA.APPROVED} (${APPROVAL_STATUS.APPROVED})`,
    allowLoginCta: true,
  },
  [APPROVAL_STATUS.REJECTED]: {
    Icon: XCircle,
    iconBoxClass: 'bg-[#D9534F]/10 border-[#D9534F]/25 text-[#D9534F]',
    title: 'درخواست عضویت رد شد',
    description:
      'درخواست عضویت شما پس از بررسی تأیید نشد و امکان ورود به داشبورد عضویت وجود ندارد. برای پیگیری می‌توانید با معرف خود یا پشتیبانی پیوند در ارتباط باشید.',
    statusBadgeText: `${APPROVAL_STATUS_LABELS_FA.REJECTED} (${APPROVAL_STATUS.REJECTED})`,
    allowLoginCta: false,
  },
  [MEMBERSHIP_STATUS.INACTIVE]: {
    Icon: ShieldOff,
    iconBoxClass: 'bg-[#E6A23C]/12 border-[#E6A23C]/30 text-[#D97706]',
    title: 'عضویت شما غیرفعال است',
    description:
      'وضعیت عضویت حساب کاربری شما در حال حاضر غیرفعال (INACTIVE) ثبت شده و دسترسی به داشبورد عضو مسدود است. جهت بررسی و فعال‌سازی مجدد با پشتیبانی پیوند تماس بگیرید.',
    statusBadgeText: `${MEMBERSHIP_STATUS_LABELS_FA.INACTIVE} (${MEMBERSHIP_STATUS.INACTIVE})`,
    allowLoginCta: false,
  },
  [MEMBERSHIP_STATUS.SUSPENDED]: {
    Icon: Ban,
    iconBoxClass: 'bg-[#D9534F]/10 border-[#D9534F]/25 text-[#D9534F]',
    title: 'حساب عضویت تعلیق شده است',
    description:
      'دسترسی حساب کاربری شما به دلیل تعلیق عضویت (SUSPENDED) متوقف شده و امکان ورود به داشبورد وجود ندارد. برای دریافت جزئیات و رفع تعلیق با پشتیبانی رسمی پیوند تماس بگیرید.',
    statusBadgeText: `${MEMBERSHIP_STATUS_LABELS_FA.SUSPENDED} (${MEMBERSHIP_STATUS.SUSPENDED})`,
    allowLoginCta: false,
  },
};

export default function RegistrationStatusPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const initialPayload = useMemo(() => {
    const stateData = location.state?.statusPayload || readStoredRegistration() || {};
    const queryApproval = String(searchParams.get('approval') || '').toUpperCase();
    const queryMembership = String(searchParams.get('membership') || '').toUpperCase();

    const approvalStatus = Object.values(APPROVAL_STATUS).includes(queryApproval)
      ? queryApproval
      : stateData.approvalStatus || APPROVAL_STATUS.PENDING;

    const membershipStatus = Object.values(MEMBERSHIP_STATUS).includes(queryMembership)
      ? queryMembership
      : stateData.membershipStatus ||
        (approvalStatus === APPROVAL_STATUS.APPROVED
          ? MEMBERSHIP_STATUS.ACTIVE
          : MEMBERSHIP_STATUS.INACTIVE);

    return {
      fullName: stateData.fullName || '',
      phone: stateData.phone || '',
      referralCode: stateData.referralCode || '',
      referrerName: stateData.referrerName || '',
      submittedAt: stateData.submittedAt || '',
      approvalStatus,
      membershipStatus,
      rejectionReason: stateData.rejectionReason || '',
      reviewedAt: stateData.reviewedAt || '',
    };
  }, [location.state, searchParams]);

  const [overridePreset, setOverridePreset] = useState(null);

  const activeData = useMemo(() => {
    if (!overridePreset) return initialPayload;
    return {
      ...initialPayload,
      approvalStatus: overridePreset.approvalStatus,
      membershipStatus: overridePreset.membershipStatus,
      rejectionReason:
        overridePreset.key === 'REJECTED'
          ? initialPayload.rejectionReason || overridePreset.rejectionReason
          : '',
      reviewedAt:
        overridePreset.key === 'REJECTED'
          ? initialPayload.reviewedAt || overridePreset.reviewedAt
          : '',
    };
  }, [initialPayload, overridePreset]);

  const displayKey = resolveDisplayState(activeData);
  const config = STATE_CONFIG[displayKey] || STATE_CONFIG[APPROVAL_STATUS.PENDING];
  const StatusIcon = config.Icon;

  const hasSummaryRows =
    Boolean(activeData.fullName) ||
    Boolean(activeData.phone) ||
    Boolean(activeData.referralCode) ||
    Boolean(activeData.referrerName);

  const previewSwitcher = (
    <section
      aria-label="پیش‌نمایش وضعیت‌های MemberProfile"
      className="bg-white border border-[#E3E8F0] rounded-xl p-4"
    >
      <p className="text-xs font-semibold text-[#182230] mb-2.5">
        پیش‌نمایش وضعیت‌های ApprovalStatus و MembershipStatus (شبیه‌سازی فرانت‌اند)
      </p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="انتخاب وضعیت پیش‌نمایش">
        {PREVIEW_PRESETS.map((preset) => {
          const isActive = displayKey === preset.key;
          return (
            <button
              key={preset.key}
              type="button"
              onClick={() => setOverridePreset(preset)}
              aria-pressed={isActive}
              dir="ltr"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-numeric font-medium border transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#152238] text-white border-[#152238]'
                  : 'bg-[#F5F7FB] text-[#182230] border-[#E3E8F0] hover:border-[#3867E8]/50'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <AuthLayout variant="centered" footerNote={previewSwitcher}>
      <div className="text-center">
        <div
          className={`w-12 h-12 mx-auto rounded-xl border flex items-center justify-center ${config.iconBoxClass}`}
        >
          <StatusIcon className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#182230]">{config.title}</h1>
        <p className="mt-2 text-sm text-[#64748B] leading-relaxed">{config.description}</p>
      </div>

      {/* Exact Django Status Details */}
      <dl className="mt-5 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] p-4 space-y-2.5 text-xs sm:text-sm">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#64748B]">وضعیت تأیید (ApprovalStatus)</dt>
          <dd className="font-semibold text-[#182230] text-end">
            <span>{APPROVAL_STATUS_LABELS_FA[activeData.approvalStatus]}</span>
            <span className="text-[#64748B] mx-1">·</span>
            <span dir="ltr" className="font-numeric text-xs text-[#64748B]">
              {activeData.approvalStatus}
            </span>
          </dd>
        </div>

        <div className="flex items-center justify-between gap-2">
          <dt className="text-[#64748B]">وضعیت عضویت (MembershipStatus)</dt>
          <dd className="font-semibold text-[#182230] text-end">
            <span>{MEMBERSHIP_STATUS_LABELS_FA[activeData.membershipStatus]}</span>
            <span className="text-[#64748B] mx-1">·</span>
            <span dir="ltr" className="font-numeric text-xs text-[#64748B]">
              {activeData.membershipStatus}
            </span>
          </dd>
        </div>

        {hasSummaryRows && <div className="border-t border-[#E3E8F0] my-1" />}

        {activeData.fullName && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#64748B]">متقاضی</dt>
            <dd className="font-medium text-[#182230]">{activeData.fullName}</dd>
          </div>
        )}

        {activeData.phone && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#64748B]">شماره موبایل</dt>
            <dd dir="ltr" className="font-numeric font-medium text-[#182230]">
              {activeData.phone}
            </dd>
          </div>
        )}

        {activeData.referrerName && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#64748B]">معرف</dt>
            <dd className="font-medium text-[#182230]">{activeData.referrerName}</dd>
          </div>
        )}

        {activeData.referralCode && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#64748B]">کد معرف</dt>
            <dd dir="ltr" className="font-numeric font-medium text-[#3867E8]">
              {activeData.referralCode}
            </dd>
          </div>
        )}
      </dl>

      {/* Rejection details when REJECTED */}
      {displayKey === APPROVAL_STATUS.REJECTED && activeData.rejectionReason && (
        <div
          role="alert"
          className="mt-4 rounded-lg bg-[#D9534F]/[0.06] border border-[#D9534F]/25 p-3.5 text-xs sm:text-sm text-[#991B1B]"
        >
          <div className="flex items-center justify-between gap-2 font-semibold">
            <span>علت رد درخواست</span>
            {activeData.reviewedAt && (
              <span className="text-xs font-normal text-[#B91C1C] font-numeric">
                تاریخ بررسی: {activeData.reviewedAt}
              </span>
            )}
          </div>
          <p className="mt-1.5 leading-relaxed">{activeData.rejectionReason}</p>
        </div>
      )}

      {/* Action Footer */}
      <div className="mt-6 space-y-2.5">
        {config.allowLoginCta ? (
          <Link
            to="/login"
            className="w-full h-10 sm:h-11 px-4 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ورود به حساب کاربری</span>
          </Link>
        ) : (
          <Link
            to="/login"
            className="w-full h-10 sm:h-11 px-4 rounded-lg border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] text-sm font-medium text-[#182230] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>بازگشت به صفحه ورود</span>
          </Link>
        )}
      </div>
    </AuthLayout>
  );
}
