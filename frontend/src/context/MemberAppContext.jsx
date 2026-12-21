import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_MEMBER_PROFILE, INITIAL_NOTIFICATIONS } from '../data/mock/memberData.js';
import { customerApiService } from '../services/customerApiService.js';
import { orderApiService } from '../services/orderApiService.js';
import { walletApiService } from '../services/walletApiService.js';
import { payoutApiService } from '../services/payoutApiService.js';
import { authService } from '../services/authService.js';
import { setAuthFailureHandler } from '../services/apiClient.js';
import { USER_ROLES, evaluateMemberAccess } from '../utils/authValidators.js';

const EMPTY_WALLET = {
  balance: 0,
  reservedBalance: 0,
  availableBalance: 0,
  isActive: true,
};

const MemberAppContext = createContext(null);

function formatPersianDate(isoDate) {
  if (!isoDate) return '';
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(isoDate));
  } catch {
    return '';
  }
}

function mergeUserIntoProfile(prevProfile, user) {
  if (!user) return prevProfile;
  const mp = user.member_profile;
  return {
    ...prevProfile,
    id: mp?.id ? String(mp.id) : user.id,
    memberCode: mp?.referral_code || prevProfile.memberCode,
    referralCode: mp?.referral_code || prevProfile.referralCode,
    referralLink: mp?.referral_code
      ? `${window.location.origin}/register?ref=${mp.referral_code}`
      : prevProfile.referralLink,
    username: user.phone || prevProfile.username,
    firstName: user.first_name || '',
    lastName: user.last_name || '',
    fullName: user.fullName || prevProfile.fullName,
    phone: user.phone || prevProfile.phone,
    email: user.email || '',
    city: user.city || '',
    address: user.address || '',
    iban: mp?.iban || user.iban || '',
    accountStatus: mp?.membership_status || prevProfile.accountStatus,
    registrationDate: formatPersianDate(mp?.created_at) || prevProfile.registrationDate,
    role: user.role,
  };
}

export function MemberAppProvider({ children }) {
  const [profile, setProfile] = useState(INITIAL_MEMBER_PROFILE);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [customers, setCustomers] = useState([]);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [customersError, setCustomersError] = useState('');
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [wallet, setWallet] = useState(EMPTY_WALLET);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [transactionsLoading, setTransactionsLoading] = useState(false);
  const [transactionsError, setTransactionsError] = useState('');
  const [topUpRequests, setTopUpRequests] = useState([]);
  const [payoutRequests, setPayoutRequests] = useState([]);
  const [payoutsLoading, setPayoutsLoading] = useState(false);
  const [payoutsError, setPayoutsError] = useState('');
  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(() => authService.hasStoredSession());
  const [loggedOut, setLoggedOut] = useState(() => !authService.hasStoredSession());

  const applyAuthenticatedUser = useCallback((user) => {
    setAuthUser(user);
    setLoggedOut(!user);
    if (user) {
      setProfile((prev) => mergeUserIntoProfile(prev, user));
    }
  }, []);

  const logout = useCallback(() => {
    authService.logout();
    setAuthUser(null);
    setLoggedOut(true);
    setProfile(INITIAL_MEMBER_PROFILE);
    setCustomers([]);
    setCustomersError('');
    setOrders([]);
    setOrdersError('');
    setWallet(EMPTY_WALLET);
    setWalletError('');
    setTransactions([]);
    setTransactionsError('');
    setTopUpRequests([]);
    setPayoutRequests([]);
    setPayoutsError('');
  }, []);

  const fetchWallet = useCallback(async () => {
    if (!authService.hasStoredSession()) {
      setWallet(EMPTY_WALLET);
      return { ok: false, wallet: null };
    }
    setWalletLoading(true);
    setWalletError('');
    try {
      const result = await walletApiService.getMyWallet();
      if (result.ok && result.wallet) {
        setWallet(result.wallet);
      } else {
        setWalletError(result.message || 'خطا در دریافت اطلاعات کیف پول.');
      }
      return result;
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const fetchTransactions = useCallback(async () => {
    if (!authService.hasStoredSession()) {
      setTransactions([]);
      return { ok: false, results: [], count: 0 };
    }
    setTransactionsLoading(true);
    setTransactionsError('');
    try {
      const result = await walletApiService.listAllTransactions();
      if (result.ok) {
        setTransactions(result.results);
      } else {
        setTransactionsError(result.message || 'خطا در دریافت تراکنش‌های کیف پول.');
      }
      return result;
    } finally {
      setTransactionsLoading(false);
    }
  }, []);

  const fetchPayouts = useCallback(async () => {
    if (!authService.hasStoredSession()) {
      setPayoutRequests([]);
      return { ok: false, results: [], count: 0 };
    }
    setPayoutsLoading(true);
    setPayoutsError('');
    try {
      const result = await payoutApiService.listAllPayouts();
      if (result.ok) {
        setPayoutRequests(result.results);
      } else {
        setPayoutsError(result.message || 'خطا در دریافت درخواست‌های برداشت.');
      }
      return result;
    } finally {
      setPayoutsLoading(false);
    }
  }, []);

  const fetchOrders = useCallback(async () => {
    if (!authService.hasStoredSession()) {
      setOrders([]);
      return { ok: false, results: [], count: 0 };
    }
    setOrdersLoading(true);
    setOrdersError('');
    try {
      const result = await orderApiService.listAllOrders();
      if (result.ok) {
        setOrders(result.results);
      } else {
        setOrdersError(result.message || 'خطا در دریافت فهرست سفارش‌ها.');
      }
      return result;
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  const fetchCustomers = useCallback(async ({ search = '', limit = 100, offset = 0 } = {}) => {
    if (!authService.hasStoredSession()) {
      setCustomers([]);
      return { ok: false, results: [], count: 0 };
    }
    setCustomersLoading(true);
    setCustomersError('');
    try {
      const result = await customerApiService.listCustomers({ search, limit, offset });
      if (result.ok) {
        if (!search && offset === 0) {
          setCustomers(result.results);
        }
      } else {
        setCustomersError(result.message || 'خطا در دریافت فهرست مشتریان.');
      }
      return result;
    } finally {
      setCustomersLoading(false);
    }
  }, []);

  const refreshCurrentUser = useCallback(async () => {
    if (!authService.hasStoredSession()) {
      setAuthUser(null);
      setLoggedOut(true);
      setAuthLoading(false);
      return null;
    }

    try {
      const user = await authService.getCurrentUser();
      if (user?.role === USER_ROLES.MEMBER && user.member_profile) {
        const access = evaluateMemberAccess({
          approvalStatus: user.member_profile.approval_status,
          membershipStatus: user.member_profile.membership_status,
        });
        if (!access.allowed) {
          authService.logout();
          setAuthUser(null);
          setLoggedOut(true);
          return null;
        }
      }
      applyAuthenticatedUser(user);
      return user;
    } catch {
      authService.logout();
      setAuthUser(null);
      setLoggedOut(true);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, [applyAuthenticatedUser]);

  useEffect(() => {
    setAuthFailureHandler(() => {
      setAuthUser(null);
      setLoggedOut(true);
      setProfile(INITIAL_MEMBER_PROFILE);
      setCustomers([]);
      setCustomersError('');
      setOrders([]);
      setOrdersError('');
      setWallet(EMPTY_WALLET);
      setWalletError('');
      setTransactions([]);
      setTransactionsError('');
      setTopUpRequests([]);
      setPayoutRequests([]);
      setPayoutsError('');
    });
    return () => setAuthFailureHandler(null);
  }, []);

  useEffect(() => {
    if (authService.hasStoredSession()) {
      refreshCurrentUser();
    } else {
      setAuthLoading(false);
    }
  }, [refreshCurrentUser]);

  useEffect(() => {
    if (authUser?.role === USER_ROLES.MEMBER && authUser?.member_profile) {
      const access = evaluateMemberAccess({
        approvalStatus: authUser.member_profile.approval_status,
        membershipStatus: authUser.member_profile.membership_status,
      });
      if (access.allowed) {
        fetchCustomers({ limit: 100, offset: 0 });
        fetchOrders();
        fetchWallet();
        fetchTransactions();
        fetchPayouts();
      }
    }
  }, [authUser, fetchCustomers, fetchOrders, fetchWallet, fetchTransactions, fetchPayouts]);

  const addCustomer = useCallback(
    async (payload) => {
      const result = await customerApiService.createCustomer(payload);
      if (result.ok) {
        await fetchCustomers({ limit: 100, offset: 0 });
      }
      return result;
    },
    [fetchCustomers]
  );

  const updateCustomer = useCallback(
    async (customerId, payload) => {
      const result = await customerApiService.updateCustomer(customerId, payload);
      if (result.ok) {
        await fetchCustomers({ limit: 100, offset: 0 });
      }
      return result;
    },
    [fetchCustomers]
  );

  const createOrder = useCallback(
    async ({ customer, items, paymentMethod }) => {
      const result = await orderApiService.createOrder({
        customerId: customer?.id ?? customer,
        paymentMethod,
        items,
      });
      if (result.ok) {
        await fetchOrders();
      }
      return result;
    },
    [fetchOrders]
  );

  const cancelOrder = useCallback(
    async (orderId, reason) => {
      const result = await orderApiService.cancelOrder(orderId, reason);
      if (result.ok) {
        await fetchOrders();
      }
      return result;
    },
    [fetchOrders]
  );

  const createTopUpRequest = useCallback(
    async (amount) => {
      const result = await walletApiService.createTopUp(amount);
      if (result.ok) {
        await fetchWallet();
      }
      return result;
    },
    [fetchWallet]
  );

  const createPayoutRequest = useCallback(
    async (payload) => {
      const amount = typeof payload === 'object' ? payload.amount : payload;
      const result = await payoutApiService.createPayout(amount);
      if (result.ok) {
        await Promise.all([fetchWallet(), fetchPayouts()]);
      }
      return result;
    },
    [fetchWallet, fetchPayouts]
  );

  const updateProfile = useCallback(
    async (payload) => {
      const firstName = String(payload.firstName || '').trim();
      const lastName = String(payload.lastName || '').trim();
      const email = String(payload.email || '').trim();
      const city = String(payload.city || '').trim();
      const address = String(payload.address || '').trim();
      const iban = String(payload.iban || '').replace(/\s+/g, '').toUpperCase();

      const result = await authService.updateCurrentUser({
        first_name: firstName,
        last_name: lastName,
        email,
        city,
        address,
        iban: iban || null,
      });

      if (!result.ok) {
        return result;
      }

      const refreshed = await refreshCurrentUser();
      if (!refreshed) {
        const fullName = `${firstName} ${lastName}`.trim();
        setProfile((prev) => ({
          ...prev,
          firstName,
          lastName,
          fullName: fullName || prev.fullName,
          email,
          city,
          address,
          iban,
        }));
      }

      return { ok: true, data: result.data };
    },
    [refreshCurrentUser]
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const value = useMemo(
    () => ({
      profile,
      notifications,
      customers,
      customersLoading,
      customersError,
      fetchCustomers,
      orders,
      ordersLoading,
      ordersError,
      fetchOrders,
      wallet,
      walletLoading,
      walletError,
      fetchWallet,
      transactions,
      transactionsLoading,
      transactionsError,
      fetchTransactions,
      topUpRequests,
      payoutRequests,
      payoutsLoading,
      payoutsError,
      fetchPayouts,
      authUser,
      authLoading,
      isAuthenticated: Boolean(authUser),
      loggedOut,
      setLoggedOut,
      applyAuthenticatedUser,
      refreshCurrentUser,
      logout,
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
      customersLoading,
      customersError,
      fetchCustomers,
      orders,
      ordersLoading,
      ordersError,
      fetchOrders,
      wallet,
      walletLoading,
      walletError,
      fetchWallet,
      transactions,
      transactionsLoading,
      transactionsError,
      fetchTransactions,
      topUpRequests,
      payoutRequests,
      payoutsLoading,
      payoutsError,
      fetchPayouts,
      authUser,
      authLoading,
      loggedOut,
      applyAuthenticatedUser,
      refreshCurrentUser,
      logout,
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
