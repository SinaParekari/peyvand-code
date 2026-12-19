import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVAL_STATUS,
  MEMBERSHIP_STATUS,
  USER_ROLES,
  evaluateMemberAccess,
  extractReferralCodeFromSearch,
  formatIranPhoneLocal,
  getRoleDashboardRoute,
  normalizeIranPhoneToE164,
  validateLoginForm,
  validateForgotPasswordForm,
  getPasswordRequirements,
  validateResetPasswordForm,
  validateAuthenticatedPasswordChange,
  validateMemberRegistrationForm,
} from './authValidators.js';
import { parseApiError } from '../services/apiClient.js';

test('role-based dashboard routing maps staff roles to staff dashboard and member to member dashboard', () => {
  assert.equal(getRoleDashboardRoute(USER_ROLES.SUPER_ADMIN), '/staff/dashboard');
  assert.equal(getRoleDashboardRoute(USER_ROLES.MANAGER), '/staff/dashboard');
  assert.equal(getRoleDashboardRoute(USER_ROLES.OPERATOR), '/staff/dashboard');
  assert.equal(getRoleDashboardRoute(USER_ROLES.MEMBER), '/');
});

test('validateLoginForm validates Iranian mobile phone numbers and password', () => {
  const emptyErrs = validateLoginForm({ identifier: '', password: '' });
  assert.ok(emptyErrs.identifier);
  assert.ok(emptyErrs.password);

  const nonPhone = validateLoginForm({ identifier: 'sara.mohammadi', password: 'Password123' });
  assert.ok(nonPhone.identifier);

  const okLocal = validateLoginForm({ identifier: '09123487612', password: 'Password123' });
  assert.deepEqual(okLocal, {});

  const okE164 = validateLoginForm({ identifier: '+989123487612', password: 'Password123' });
  assert.deepEqual(okE164, {});

  const okPersianDigits = validateLoginForm({ identifier: '۰۹۱۲۳۴۸۷۶۱۲', password: 'Password123' });
  assert.deepEqual(okPersianDigits, {});
});

test('phone normalization converts local, Persian, and E.164 Iranian mobiles consistently', () => {
  assert.equal(normalizeIranPhoneToE164('09123487612'), '+989123487612');
  assert.equal(normalizeIranPhoneToE164('۰۹۱۲ ۳۴۸ ۷۶۱۲'), '+989123487612');
  assert.equal(normalizeIranPhoneToE164('+989123487612'), '+989123487612');
  assert.equal(formatIranPhoneLocal('+989123487612'), '09123487612');
});

test('validateForgotPasswordForm validates Iranian mobile phone format', () => {
  assert.ok(validateForgotPasswordForm({ phone: '' }).phone);
  assert.ok(validateForgotPasswordForm({ phone: '123456' }).phone);
  assert.deepEqual(validateForgotPasswordForm({ phone: '09123487612' }), {});
});

test('password requirements and reset/change password validators enforce rules and match', () => {
  const weak = getPasswordRequirements('abc');
  assert.equal(weak.find((r) => r.id === 'minLength').met, false);
  assert.equal(weak.find((r) => r.id === 'hasNumber').met, false);

  const strong = getPasswordRequirements('Peyvand2026');
  assert.equal(strong.every((r) => r.met), true);

  const mismatch = validateResetPasswordForm({
    newPassword: 'Peyvand2026',
    confirmPassword: 'Peyvand2025',
  });
  assert.ok(mismatch.confirmPassword);

  const sameAsCurrent = validateAuthenticatedPasswordChange({
    currentPassword: 'Password123',
    newPassword: 'Password123',
    confirmPassword: 'Password123',
  });
  assert.ok(sameAsCurrent.newPassword);
});

test('extractReferralCodeFromSearch and validateMemberRegistrationForm allow optional referralCode', () => {
  assert.equal(extractReferralCodeFromSearch('?ref=abc12345'), 'ABC12345');
  assert.equal(extractReferralCodeFromSearch('?foo=bar'), '');

  const missingRequired = validateMemberRegistrationForm({
    firstName: '',
    lastName: '',
    phone: '',
    password: '',
    confirmPassword: '',
    referralCode: '',
  });
  assert.ok(missingRequired.firstName);
  assert.ok(missingRequired.lastName);
  assert.ok(missingRequired.phone);
  assert.ok(missingRequired.password);
  assert.ok(missingRequired.confirmPassword);
  assert.equal(missingRequired.referralCode, undefined);

  const validWithoutSponsor = validateMemberRegistrationForm({
    firstName: 'آرمان',
    lastName: 'نوری',
    phone: '09127778899',
    password: 'Password123',
    confirmPassword: 'Password123',
    referralCode: '',
  });
  assert.deepEqual(validWithoutSponsor, {});
});

test('evaluateMemberAccess enforces exact Django ApprovalStatus and MembershipStatus choices', () => {
  assert.equal(
    evaluateMemberAccess({
      approvalStatus: APPROVAL_STATUS.APPROVED,
      membershipStatus: MEMBERSHIP_STATUS.ACTIVE,
    }).allowed,
    true
  );

  assert.equal(
    evaluateMemberAccess({
      approvalStatus: APPROVAL_STATUS.PENDING,
      membershipStatus: MEMBERSHIP_STATUS.INACTIVE,
    }).stateKey,
    APPROVAL_STATUS.PENDING
  );

  assert.equal(
    evaluateMemberAccess({
      approvalStatus: APPROVAL_STATUS.REJECTED,
      membershipStatus: MEMBERSHIP_STATUS.INACTIVE,
    }).stateKey,
    APPROVAL_STATUS.REJECTED
  );

  assert.equal(
    evaluateMemberAccess({
      approvalStatus: APPROVAL_STATUS.APPROVED,
      membershipStatus: MEMBERSHIP_STATUS.INACTIVE,
    }).stateKey,
    MEMBERSHIP_STATUS.INACTIVE
  );

  assert.equal(
    evaluateMemberAccess({
      approvalStatus: APPROVAL_STATUS.APPROVED,
      membershipStatus: MEMBERSHIP_STATUS.SUSPENDED,
    }).stateKey,
    MEMBERSHIP_STATUS.SUSPENDED
  );
});

test('parseApiError translates DRF field errors and auth detail messages', () => {
  const loginErr = parseApiError({
    response: {
      status: 401,
      data: { detail: 'No active account found with the given credentials' },
    },
  });
  assert.equal(loginErr.status, 401);
  assert.ok(loginErr.message.includes('شماره موبایل'));

  const regErr = parseApiError(
    {
      response: {
        status: 400,
        data: {
          phone_number: ['This phone number is already registered.'],
          referral_code: ['Invalid referral code.'],
        },
      },
    },
    { phone_number: 'phone', referral_code: 'referralCode' }
  );
  assert.equal(regErr.status, 400);
  assert.ok(regErr.fieldErrors.phone.includes('قبلاً'));
  assert.ok(regErr.fieldErrors.referralCode.includes('کد معرف'));
});
