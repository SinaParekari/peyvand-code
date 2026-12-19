import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOrderTotals,
  getProfitSettlementForPaymentMethod,
  canMemberPayWithWallet,
  calculateRankProgress,
  countNetworkSubtree,
  searchNetworkTree,
  PAYMENT_METHODS,
} from './orderMath.js';
import {
  validateCustomerForm,
  validateTopUpAmount,
  validatePayoutForm,
  validatePasswordChange,
} from './validators.js';
import { formatToman, formatPhone } from './formatters.js';

test('calculateOrderTotals computes retail, member price, profit, and BV accurately', () => {
  const totals = calculateOrderTotals([
    { retailPrice: 1200000, memberPrice: 950000, bv: 45, quantity: 2 },
    { retailPrice: 500000, memberPrice: 400000, bv: 20, quantity: 1 },
  ]);
  assert.equal(totals.itemCount, 3);
  assert.equal(totals.totalRetailPrice, 2900000);
  assert.equal(totals.totalMemberPrice, 2300000);
  assert.equal(totals.estimatedRetailProfit, 600000);
  assert.equal(totals.totalBv, 110);
});

test('payment method profit settlement rules prevent double-crediting retail profit', () => {
  const walletSettlement = getProfitSettlementForPaymentMethod(PAYMENT_METHODS.WALLET);
  assert.equal(walletSettlement.walletWillBeCredited, false);
  assert.equal(walletSettlement.memberPaysCompany, true);

  const linkSettlement = getProfitSettlementForPaymentMethod(PAYMENT_METHODS.PUBLIC_MOCK_LINK);
  assert.equal(linkSettlement.walletWillBeCredited, true);
  assert.equal(linkSettlement.customerPaysCompany, true);
});

test('canMemberPayWithWallet checks balance threshold', () => {
  assert.equal(canMemberPayWithWallet(1500000, 2000000), true);
  assert.equal(canMemberPayWithWallet(2500000, 2000000), false);
  assert.equal(canMemberPayWithWallet(0, 2000000), false);
});

test('validatePayoutForm enforces available balance and SHEBA format', () => {
  const overBalance = validatePayoutForm(
    { amount: 5000000, sheba: 'IR120170000000123456789012', accountHolder: 'سارا محمدی' },
    3200000
  );
  assert.ok(overBalance.amount);
  assert.equal(overBalance.sheba, undefined);

  const valid = validatePayoutForm(
    { amount: 1500000, sheba: 'IR120170000000123456789012', accountHolder: 'سارا محمدی' },
    3200000
  );
  assert.deepEqual(valid, {});
});

test('validateCustomerForm rejects invalid phone, postalCode, and short address', () => {
  const errs = validateCustomerForm({
    fullName: 'ع',
    phone: '12345',
    postalCode: '1234',
    address: 'تهران'.slice(0, 3),
  });
  assert.ok(errs.fullName);
  assert.ok(errs.phone);
  assert.ok(errs.postalCode);
  assert.ok(errs.address);

  const ok = validateCustomerForm({
    fullName: 'علی رضایی',
    phone: '09123456789',
    postalCode: '1234567890',
    address: 'تهران، خیابان ولیعصر، کوچه بهار، پلاک ۱۴',
  });
  assert.deepEqual(ok, {});
});

test('validateTopUpAmount and validatePasswordChange enforce bounds', () => {
  assert.ok(validateTopUpAmount(50000));
  assert.equal(validateTopUpAmount(500000), null);

  const pwErr = validatePasswordChange({
    currentPassword: 'Password123',
    newPassword: 'short',
    confirmPassword: 'other',
  });
  assert.ok(pwErr.newPassword);
  assert.ok(pwErr.confirmPassword);
});

test('network tree helpers count members, depth, and filter nodes', () => {
  const tree = {
    id: 'root',
    fullName: 'سارا محمدی',
    status: 'ACTIVE',
    children: [
      {
        id: 'c1',
        fullName: 'آرش کریمی',
        status: 'ACTIVE',
        children: [{ id: 'c1-1', fullName: 'نیلوفر امینی', status: 'INACTIVE', children: [] }],
      },
      { id: 'c2', fullName: 'مریم شریفی', status: 'ACTIVE', children: [] },
    ],
  };
  const stats = countNetworkSubtree(tree);
  assert.equal(stats.totalMembers, 3);
  assert.equal(stats.activeMembers, 2);
  assert.equal(stats.maxDepth, 2);

  const filtered = searchNetworkTree(tree, 'نیلوفر');
  assert.equal(filtered.children.length, 1);
  assert.equal(filtered.children[0].children[0].id, 'c1-1');
});

test('formatters and rank progress format cleanly', () => {
  assert.equal(formatToman(2450000), '2,450,000 تومان');
  assert.equal(formatPhone('09123456789'), '0912 345 6789');
  assert.equal(calculateRankProgress(750, 1000), 75);
  assert.equal(calculateRankProgress(1200, 1000), 100);
});
