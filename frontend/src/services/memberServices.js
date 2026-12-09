/**
 * Frontend-only service layer wrapping mock operations cleanly so Django API integration
 * can replace these functions later without changing UI components.
 */
import { MOCK_PRODUCTS } from '../data/mock/catalogData.js';
import { COMMISSION_CYCLES, MOCK_COMMISSIONS, MOCK_NETWORK_TREE, MOCK_RANK_DATA } from '../data/mock/financeNetworkData.js';
import { calculateOrderTotals, getProfitSettlementForPaymentMethod, PAYMENT_METHODS } from '../utils/orderMath.js';

export const customerService = {
  createCustomerRecord(payload, existingCount) {
    const nextNumber = 1001 + existingCount;
    return {
      id: `CUS-${nextNumber}`,
      fullName: payload.fullName.trim(),
      phone: payload.phone.replace(/\s+/g, ''),
      altPhone: (payload.altPhone || '').trim(),
      email: (payload.email || '').trim(),
      city: (payload.city || 'تهران').trim(),
      address: payload.address.trim(),
      notes: (payload.notes || '').trim(),
      createdAt: '1405/08/30',
    };
  },
};

export const orderService = {
  getProducts() {
    return MOCK_PRODUCTS;
  },

  buildMockOrder({ customer, items, paymentMethod, existingCount }) {
    const totals = calculateOrderTotals(items);
    const settlement = getProfitSettlementForPaymentMethod(paymentMethod);
    const orderNum = `ORD-1405-${String(846 + existingCount).padStart(4, '0')}`;
    const isWallet = paymentMethod === PAYMENT_METHODS.WALLET;

    return {
      id: orderNum,
      customerId: customer.id,
      customerName: customer.fullName,
      customerPhone: customer.phone,
      customerAddress: customer.address,
      createdAt: '1405/08/30',
      // Frontend simulates creation; payment verification / wallet credit belong to Django backend
      status: isWallet ? 'PENDING' : 'PENDING',
      paymentStatus: isWallet ? 'PENDING_WALLET_DEBIT' : 'AWAITING_PAYMENT',
      paymentMethod,
      profitSettlementMode: settlement.mode,
      profitSettlementStatus: isWallet ? 'SETTLED_EXTERNALLY' : 'PENDING_DELIVERY',
      paymentLink: isWallet ? null : `https://pay.peyvand.ir/mock/${orderNum}`,
      paymentReference: null,
      items: items.map((item) => ({
        productId: item.id || item.productId,
        name: item.name,
        quantity: item.quantity,
        retailPrice: item.retailPrice,
        memberPrice: item.memberPrice,
        bv: item.bv,
      })),
      totalRetailPrice: totals.totalRetailPrice,
      totalMemberPrice: totals.totalMemberPrice,
      retailProfit: totals.estimatedRetailProfit,
      totalBv: totals.totalBv,
      timeline: [
        { key: 'CREATED', label: 'ثبت پیش‌نویس سفارش در پنل عضو', date: '1405/08/30 - اکنون', completed: true },
        {
          key: 'PAYMENT_INITIATED',
          label: isWallet
            ? 'در انتظار تایید کسر از کیف پول در سرور'
            : 'ایجاد لینک پرداخت مشتری (در انتظار پرداخت)',
          date: '1405/08/30 - اکنون',
          completed: true,
        },
        { key: 'PAYMENT_CONFIRMED', label: 'تایید نهایی پرداخت', date: null, completed: false },
        { key: 'PROCESSING', label: 'آماده‌سازی در انبار شرکت', date: null, completed: false },
        { key: 'SHIPPED', label: 'ارسال مرسوله', date: null, completed: false },
        { key: 'DELIVERED', label: 'تحویل به مشتری', date: null, completed: false },
      ],
    };
  },
};

export const walletService = {
  createPendingTopUpRequest(amount, existingCount) {
    const id = `TOP-1405-${219 + existingCount}`;
    const ref = `SHP-SIM-${Math.floor(100000 + Math.random() * 900000)}`;
    return {
      id,
      amount: Number(amount),
      status: 'PENDING_VERIFICATION',
      createdAt: '1405/08/30 - اکنون',
      completedAt: null,
      paymentReference: ref,
      attempts: [
        {
          id: `ATT-${Date.now()}`,
          date: '1405/08/30 - اکنون',
          gateway: 'درگاه پرداخت شبیه‌سازی (در انتظار تایید سرور)',
          status: 'PENDING',
          ref,
        },
      ],
    };
  },
};

export const payoutService = {
  createPendingPayoutRequest(payload, existingCount) {
    const id = `PAYOUT-1405-${113 + existingCount}`;
    return {
      id,
      amount: Number(payload.amount),
      requestedAt: '1405/08/30',
      paidAt: null,
      status: 'PENDING',
      sheba: payload.sheba.replace(/\s+/g, '').toUpperCase(),
      accountHolder: payload.accountHolder.trim(),
      bankName: payload.bankName || 'بانک انتخابی',
      description: (payload.description || '').trim(),
      rejectionReason: null,
      externalReference: null,
      statusHistory: [
        { status: 'PENDING', label: 'ثبت درخواست توسط عضو (در انتظار بررسی واحد مالی)', date: '1405/08/30 - اکنون' },
      ],
    };
  },
};

export const commissionService = {
  getCycles() {
    return COMMISSION_CYCLES;
  },
  getCommissions() {
    return MOCK_COMMISSIONS;
  },
};

export const networkService = {
  getTree() {
    return MOCK_NETWORK_TREE;
  },
  getRankData() {
    return MOCK_RANK_DATA;
  },
};
