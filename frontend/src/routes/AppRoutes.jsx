import React from 'react';
import { Route, Routes } from 'react-router-dom';
import MemberLayout from '../layouts/MemberLayout.jsx';
import DashboardPage from '../pages/dashboard/DashboardPage.jsx';
import CustomersPage from '../pages/customers/CustomersPage.jsx';
import CustomerDetailPage from '../pages/customers/CustomerDetailPage.jsx';
import OrdersPage from '../pages/orders/OrdersPage.jsx';
import CreateOrderPage from '../pages/orders/CreateOrderPage.jsx';
import OrderDetailPage from '../pages/orders/OrderDetailPage.jsx';
import PublicOrderPaymentPage from '../pages/orders/PublicOrderPaymentPage.jsx';
import PublicOrderPaymentCallbackPage from '../pages/orders/PublicOrderPaymentCallbackPage.jsx';
import NetworkPage from '../pages/network/NetworkPage.jsx';
import ReferralPage from '../pages/referral/ReferralPage.jsx';
import CommissionsPage from '../pages/commissions/CommissionsPage.jsx';
import RankPage from '../pages/rank/RankPage.jsx';
import WalletPage from '../pages/wallet/WalletPage.jsx';
import WalletTopUpPage from '../pages/wallet/WalletTopUpPage.jsx';
import WalletTopUpDetailPage from '../pages/wallet/WalletTopUpDetailPage.jsx';
import WalletTopUpPaymentPage from '../pages/wallet/WalletTopUpPaymentPage.jsx';
import ZibalCallbackPage from '../pages/wallet/ZibalCallbackPage.jsx';
import PayoutsPage from '../pages/payouts/PayoutsPage.jsx';
import ProfilePage from '../pages/profile/ProfilePage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import LoginPage from '../pages/auth/LoginPage.jsx';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage.jsx';
import ResetPasswordPage from '../pages/auth/ResetPasswordPage.jsx';
import ChangePasswordPage from '../pages/auth/ChangePasswordPage.jsx';
import StaffRedirectNoticePage from '../pages/auth/StaffRedirectNoticePage.jsx';
import RegisterPage from '../pages/auth/RegisterPage.jsx';
import RegistrationStatusPage from '../pages/auth/RegistrationStatusPage.jsx';

export default function AppRoutes() {
  return (
    <Routes>
      {/* Standalone Authentication, Registration & Role Redirect Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/registration/pending" element={<RegistrationStatusPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/staff/dashboard" element={<StaffRedirectNoticePage />} />
      <Route path="/wallet/payments/zibal/callback" element={<ZibalCallbackPage />} />

      {/* Standalone Public Customer Order Payment Routes (no login required) */}
      <Route path="/pay/:token" element={<PublicOrderPaymentPage />} />
      <Route path="/pay/:token/callback" element={<PublicOrderPaymentCallbackPage />} />
      <Route path="/orders/payments/zibal/callback" element={<PublicOrderPaymentCallbackPage />} />

      {/* Existing Authenticated Member Panel Routes */}
      <Route element={<MemberLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="orders/create" element={<CreateOrderPage />} />
        <Route path="orders/:orderId" element={<OrderDetailPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:customerId" element={<CustomerDetailPage />} />
        <Route path="network" element={<NetworkPage />} />
        <Route path="referral" element={<ReferralPage />} />
        <Route path="commissions" element={<CommissionsPage />} />
        <Route path="rank" element={<RankPage />} />
        <Route path="wallet" element={<WalletPage />} />
        <Route path="wallet/top-up" element={<WalletTopUpPage />} />
        <Route path="wallet/top-up/:topupId/pay" element={<WalletTopUpPaymentPage />} />
        <Route path="wallet/top-up/:topupId" element={<WalletTopUpDetailPage />} />
        <Route path="payouts" element={<PayoutsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="profile/change-password" element={<ChangePasswordPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
