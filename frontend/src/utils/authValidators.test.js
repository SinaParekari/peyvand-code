import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVAL_STATUS,
  MEMBERSHIP_STATUS,
  USER_ROLES,
  evaluateMemberAccess,
  extractReferralCodeFromSearch,
  getRoleDashboardRoute,
  validateLoginForm,
  validateForgotPasswordForm,
  getPasswordRequirements,
  validateResetPasswordForm,
  validateAuthenticatedPasswordChange,
  validateMemberRegistrationForm,
} from './authValidators.js';
import { authService } from '../services/authService.js';

test('role-based dashboard routing maps staff roles to staff dashboard and member to member dashboard', () => {
  assert.equal(getRoleDashboardRoute(USER_ROLES.SUPER_ADMIN), '/staff/dashboard');
  assert.equal(getRoleDashboardRoute(USER_ROLES.MANAGER), '/staff/dashboard');
  assert.equal(getRoleDashboardRoute(USER_ROLES.OPERATOR), '/staff/dashboard');
  assert.equal(getRoleDashboardRoute(USER_ROLES.MEMBER), '/');
});

test('validateLoginForm catches empty or short inputs', () => {
  const emptyErrs = validateLoginForm({ identifier: '', password: '' });
  assert.ok(emptyErrs.identifier);
  assert.ok(emptyErrs.password);

  const ok = validateLoginForm({ identifier: 'sara.mohammadi', password: 'Password123' });
  assert.deepEqual(ok, {});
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

test('authService simulates role login and blocks PENDING, REJECTED, INACTIVE, and SUSPENDED members', async () => {
  const memberRes = await authService.login(
    { identifier: 'sara.mohammadi', password: 'Password123' },
    { skipDelay: true }
  );
  assert.equal(memberRes.ok, true);
  assert.equal(memberRes.redirectTo, '/');
  assert.equal(memberRes.user.role, USER_ROLES.MEMBER);

  const adminRes = await authService.login(
    { identifier: '09121000001', password: 'Password123' },
    { skipDelay: true }
  );
  assert.equal(adminRes.ok, true);
  assert.equal(adminRes.redirectTo, '/staff/dashboard');
  assert.equal(adminRes.user.role, USER_ROLES.SUPER_ADMIN);

  const pendingRes = await authService.login(
    { identifier: 'pending.member', password: 'Password123' },
    { skipDelay: true }
  );
  assert.equal(pendingRes.ok, false);
  assert.equal(pendingRes.code, 'APPROVAL_PENDING');
  assert.equal(pendingRes.approvalStatus, APPROVAL_STATUS.PENDING);

  const rejectedRes = await authService.login(
    { identifier: 'rejected.member', password: 'Password123' },
    { skipDelay: true }
  );
  assert.equal(rejectedRes.ok, false);
  assert.equal(rejectedRes.code, 'APPROVAL_REJECTED');
  assert.ok(rejectedRes.rejectionReason.length > 0);

  const inactiveRes = await authService.login(
    { identifier: 'inactive.member', password: 'Password123' },
    { skipDelay: true }
  );
  assert.equal(inactiveRes.ok, false);
  assert.equal(inactiveRes.code, 'MEMBERSHIP_INACTIVE');
  assert.equal(inactiveRes.membershipStatus, MEMBERSHIP_STATUS.INACTIVE);

  const suspendedRes = await authService.login(
    { identifier: 'suspended.member', password: 'Password123' },
    { skipDelay: true }
  );
  assert.equal(suspendedRes.ok, false);
  assert.equal(suspendedRes.code, 'MEMBERSHIP_SUSPENDED');
  assert.equal(suspendedRes.membershipStatus, MEMBERSHIP_STATUS.SUSPENDED);

  const badRes = await authService.login(
    { identifier: 'sara.mohammadi', password: 'WrongPassword' },
    { skipDelay: true }
  );
  assert.equal(badRes.ok, false);
  assert.equal(badRes.code, 'INVALID_CREDENTIALS');
});

test('authService simulates optional referral validation and registration with or without sponsor code', async () => {
  const emptyRef = await authService.validateReferralCode('', { skipDelay: true });
  assert.equal(emptyRef.ok, true);
  assert.equal(emptyRef.empty, true);
  assert.equal(emptyRef.referrer, null);

  const invalidRef = await authService.validateReferralCode('NOPE999', { skipDelay: true });
  assert.equal(invalidRef.ok, false);
  assert.equal(invalidRef.code, 'REFERRAL_INVALID');

  const validRef = await authService.validateReferralCode('abc12345', { skipDelay: true });
  assert.equal(validRef.ok, true);
  assert.equal(validRef.referrer.referralCode, 'ABC12345');

  const regWithoutSponsor = await authService.registerMember(
    {
      firstName: 'آرمان',
      lastName: 'نوری',
      phone: '09127778899',
      password: 'Password123',
      referralCode: '',
    },
    { skipDelay: true }
  );
  assert.equal(regWithoutSponsor.ok, true);
  assert.equal(regWithoutSponsor.redirectTo, '/registration/pending');
  assert.equal(regWithoutSponsor.registration.role, USER_ROLES.MEMBER);
  assert.equal(regWithoutSponsor.registration.approvalStatus, APPROVAL_STATUS.PENDING);
  assert.equal(regWithoutSponsor.registration.membershipStatus, MEMBERSHIP_STATUS.INACTIVE);
  assert.equal(regWithoutSponsor.registration.referralCode, '');

  const dupPhone = await authService.registerMember(
    {
      firstName: 'آرمان',
      lastName: 'نوری',
      phone: '09123487612',
      password: 'Password123',
      referralCode: 'ABC12345',
    },
    { skipDelay: true }
  );
  assert.equal(dupPhone.ok, false);
  assert.equal(dupPhone.code, 'PHONE_ALREADY_EXISTS');

  const regWithSponsor = await authService.registerMember(
    {
      firstName: 'آرمان',
      lastName: 'نوری',
      phone: '09127778899',
      password: 'Password123',
      referralCode: 'ABC12345',
    },
    { skipDelay: true }
  );
  assert.equal(regWithSponsor.ok, true);
  assert.equal(regWithSponsor.redirectTo, '/registration/pending');
  assert.equal(regWithSponsor.registration.referralCode, 'ABC12345');
  assert.equal(regWithSponsor.registration.referrerName, 'سارا محمدی');
});

test('authService simulates password recovery, reset, and change password error/success', async () => {
  const recovery = await authService.requestPasswordRecovery(
    { phone: '09123487612' },
    { skipDelay: true }
  );
  assert.equal(recovery.ok, true);
  assert.equal(recovery.maskedPhone, '0912***612');

  const wrongCurrent = await authService.changePassword(
    { currentPassword: 'wrong', newPassword: 'NewPassword9' },
    { skipDelay: true }
  );
  assert.equal(wrongCurrent.ok, false);
  assert.equal(wrongCurrent.code, 'INVALID_CURRENT_PASSWORD');

  const okChange = await authService.changePassword(
    { currentPassword: 'Password123', newPassword: 'NewPassword9' },
    { skipDelay: true }
  );
  assert.equal(okChange.ok, true);
});
