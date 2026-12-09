/**
 * Pure business calculation helpers for PEYVAND orders, retail profit, BV, and payout constraints.
 * Note: Frontend calculations are illustrative; Django backend performs authoritative calculation.
 */

export const PAYMENT_METHODS = {
  WALLET: 'WALLET',
  PUBLIC_MOCK_LINK: 'PUBLIC_MOCK_LINK',
};

export const PROFIT_SETTLEMENT_MODES = {
  EXTERNAL_DIRECT: 'EXTERNAL_DIRECT',
  CREDIT_AFTER_DELIVERY: 'CREDIT_AFTER_DELIVERY',
};

export function calculateOrderTotals(items = []) {
  return items.reduce(
    (acc, item) => {
      const qty = Math.max(0, Number(item.quantity) || 0);
      const retailPrice = Math.max(0, Number(item.retailPrice) || 0);
      const memberPrice = Math.max(0, Number(item.memberPrice) || 0);
      const bv = Math.max(0, Number(item.bv) || 0);

      const lineRetail = retailPrice * qty;
      const lineMember = memberPrice * qty;
      const lineProfit = Math.max(0, lineRetail - lineMember);
      const lineBv = bv * qty;

      acc.itemCount += qty;
      acc.totalRetailPrice += lineRetail;
      acc.totalMemberPrice += lineMember;
      acc.estimatedRetailProfit += lineProfit;
      acc.totalBv += lineBv;
      return acc;
    },
    {
      itemCount: 0,
      totalRetailPrice: 0,
      totalMemberPrice: 0,
      estimatedRetailProfit: 0,
      totalBv: 0,
    }
  );
}

export function getProfitSettlementForPaymentMethod(paymentMethod) {
  if (paymentMethod === PAYMENT_METHODS.WALLET) {
    return {
      mode: PROFIT_SETTLEMENT_MODES.EXTERNAL_DIRECT,
      label: 'تسویه مستقیم خارج از سامانه (سود خرده‌فروشی مجدداً به کیف پول واریز نمی‌شود)',
      walletWillBeCredited: false,
      memberPaysCompany: true,
      customerPaysCompany: false,
    };
  }
  return {
    mode: PROFIT_SETTLEMENT_MODES.CREDIT_AFTER_DELIVERY,
    label: 'واریز سود خرده‌فروشی به کیف پول پس از تحویل موفق سفارش',
    walletWillBeCredited: true,
    memberPaysCompany: false,
    customerPaysCompany: true,
  };
}

export function canMemberPayWithWallet(totalMemberPrice, availableWalletBalance) {
  return Number(availableWalletBalance) >= Number(totalMemberPrice) && Number(totalMemberPrice) > 0;
}

export function calculateRankProgress(currentValue, requiredValue) {
  const req = Number(requiredValue) || 0;
  const cur = Math.max(0, Number(currentValue) || 0);
  if (req <= 0) return 100;
  return Math.min(100, Math.round((cur / req) * 100));
}

export function countNetworkSubtree(node) {
  if (!node) return { totalMembers: 0, maxDepth: 0, activeMembers: 0 };
  const children = Array.isArray(node.children) ? node.children : [];
  if (children.length === 0) {
    return {
      totalMembers: 0,
      maxDepth: 0,
      activeMembers: 0,
    };
  }

  let totalMembers = 0;
  let maxDepth = 0;
  let activeMembers = 0;

  for (const child of children) {
    totalMembers += 1;
    if (child.status === 'ACTIVE') activeMembers += 1;
    const sub = countNetworkSubtree(child);
    totalMembers += sub.totalMembers;
    activeMembers += sub.activeMembers;
    maxDepth = Math.max(maxDepth, 1 + sub.maxDepth);
  }

  return { totalMembers, maxDepth, activeMembers };
}

export function searchNetworkTree(node, query) {
  if (!node) return null;
  const q = String(query || '').trim().toLowerCase();
  if (!q) return node;

  const selfMatches =
    String(node.fullName || '').toLowerCase().includes(q) ||
    String(node.username || '').toLowerCase().includes(q) ||
    String(node.rank || '').toLowerCase().includes(q) ||
    String(node.memberCode || '').toLowerCase().includes(q);

  const matchedChildren = (node.children || [])
    .map((child) => searchNetworkTree(child, q))
    .filter(Boolean);

  if (selfMatches || matchedChildren.length > 0) {
    return {
      ...node,
      children: selfMatches && matchedChildren.length === 0 ? node.children : matchedChildren,
      _matched: selfMatches,
    };
  }
  return null;
}
