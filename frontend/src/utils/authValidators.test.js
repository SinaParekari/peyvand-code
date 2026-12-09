import test from 'node:test';
import assert from 'node:assert/strict';
import {
  USER_ROLES,
  getRoleDashboardRoute,
  validateLoginForm,
  validateForgotPasswordForm,
  getPasswordRequirements,
  validateResetPasswordForm,
  validateAuthenticatedPasswordChange,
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

test('authService simulates active role login, disabled account, and invalid credentials', async () => {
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

  const disabledRes = await authService.login(
    { identifier: 'inactive.member', password: 'Password123' },
    { skipDelay: true }
  );
  assert.equal(disabledRes.ok, false);
  assert.equal(disabledRes.code, 'ACCOUNT_DISABLED');

  const badRes = await authService.login(
    { identifier: 'sara.mohammadi', password: 'WrongPassword' },
    { skipDelay: true }
  );
  assert.equal(badRes.ok, false);
  assert.equal(badRes.code, 'INVALID_CREDENTIALS');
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
