import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { INITIAL_MEMBER_PROFILE, INITIAL_NOTIFICATIONS } from '../data/mock/memberData.js';
import { INITIAL_CUSTOMERS, INITIAL_ORDERS } from '../data/mock/customersOrdersData.js';
import {
  INITIAL_PAYOUT_REQUESTS,
  INITIAL_TOP_UP_REQUESTS,
  INITIAL_WALLET,
  INITIAL_WALLET_TRANSACTIONS,
} from '../data/mock/financeNetworkData.js';
import {
  customerService,
  orderService,
  payoutService,
  walletService,
} from '../services/memberServices.js';

const MemberAppContext = createContext(null);

export function MemberAppProvider({ children }) {
  const [profile, setProfile] = useState(INITIAL_MEMBER_PROFILE);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [customers, setCustomers] = useState(INITIAL_CUSTOMERS);
  const [orders, setOrders] = useState(INITIAL_ORDERS);
  const [wallet] = useState(INITIAL_WALLET);
  const [transactions] = useState(INITIAL_WALLET_TRANSACTIONS);
  const [topUpRequests, setTopUpRequests] = useState(INITIAL_TOP_UP_REQUESTS);
  const [payoutRequests, setPayoutRequests] = useState(INITIAL_PAYOUT_REQUESTS);
  const [loggedOut, setLoggedOut] = useState(false);

  const addCustomer = useCallback((payload) => {
    let created = null;
    setCustomers((prev) => {
      created = customerService.createCustomerRecord(payload, prev.length);
      return [created, ...prev];
    });
    return created;
  }, []);

  const updateCustomer = useCallback((customerId, payload) => {
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId
          ? {
              ...c,
              fullName: payload.fullName.trim(),
              phone: payload.phone.replace(/\s+/g, ''),
              altPhone: (payload.altPhone || '').trim(),
              email: (payload.email || '').trim(),
              city: (payload.city || c.city).trim(),
              address: payload.address.trim(),
              notes: (payload.notes || '').trim(),
            }
          : c
      )
    );
  }, []);

  const createOrder = useCallback(({ customer, items, paymentMethod }) => {
    let createdOrder = null;
    setOrders((prev) => {
      createdOrder = orderService.buildMockOrder({
        customer,
        items,
        paymentMethod,
        existingCount: prev.length,
      });
      return [createdOrder, ...prev];
    });
    return createdOrder;
  }, []);

  const cancelOrder = useCallback((orderId) => {
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId || ord.status !== 'PENDING') return ord;
        return {
          ...ord,
          status: 'CANCELLED',
          paymentStatus: 'CANCELLED',
          profitSettlementStatus: 'NOT_APPLICABLE',
          timeline: [
            ...ord.timeline.filter((t) => t.completed),
            {
              key: 'CANCELLED',
              label: 'لغو سفارش توسط عضو پیش از تایید پرداخت',
              date: '1405/08/30 - اکنون',
              completed: true,
              isDanger: true,
            },
          ],
        };
      })
    );
  }, []);

  const createTopUpRequest = useCallback((amount) => {
    let created = null;
    setTopUpRequests((prev) => {
      created = walletService.createPendingTopUpRequest(amount, prev.length);
      return [created, ...prev];
    });
    return created;
  }, []);

  const createPayoutRequest = useCallback((payload) => {
    let created = null;
    setPayoutRequests((prev) => {
      created = payoutService.createPendingPayoutRequest(payload, prev.length);
      return [created, ...prev];
    });
    return created;
  }, []);

  const updateProfile = useCallback((payload) => {
    setProfile((prev) => ({
      ...prev,
      fullName: payload.fullName.trim(),
      phone: payload.phone.replace(/\s+/g, ''),
      email: (payload.email || '').trim(),
      city: (payload.city || prev.city).trim(),
      address: (payload.address || prev.address).trim(),
      // Sponsor, username, memberCode, accountStatus remain strictly read-only
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const value = useMemo(
    () => ({
      profile,
      notifications,
      customers,
      orders,
      wallet,
      transactions,
      topUpRequests,
      payoutRequests,
      loggedOut,
      setLoggedOut,
      addCustomer,
      updateCustomer,
      createOrder,
      cancelOrder,
      createTopUpRequest,
      createPayoutRequest,
      updateProfile,
      markAllNotificationsRead,
    }),
    [
      profile,
      notifications,
      customers,
      orders,
      wallet,
      transactions,
      topUpRequests,
      payoutRequests,
      loggedOut,
      addCustomer,
      updateCustomer,
      createOrder,
      cancelOrder,
      createTopUpRequest,
      createPayoutRequest,
      updateProfile,
      markAllNotificationsRead,
    ]
  );

  return <MemberAppContext.Provider value={value}>{children}</MemberAppContext.Provider>;
}

export function useMemberApp() {
  const ctx = useContext(MemberAppContext);
  if (!ctx) {
    throw new Error('useMemberApp must be used within MemberAppProvider');
  }
  return ctx;
}
