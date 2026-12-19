import React, { useState } from 'react';
import { Navigate, Outlet, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import Sidebar, { MobileNavigation } from '../components/layout/Sidebar.jsx';
import Topbar from '../components/layout/Topbar.jsx';
import { ConfirmationDialog } from '../components/common/Modal.jsx';
import { useMemberApp } from '../context/MemberAppContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function MemberLayout() {
  const navigate = useNavigate();
  const { profile, authLoading, isAuthenticated, logout } = useMemberApp();
  const { showToast } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const handleConfirmLogout = () => {
    setLogoutModalOpen(false);
    logout();
    showToast({
      title: 'خروج از پنل عضو انجام شد',
      description: 'نشست کاربری شما با موفقیت بسته شد.',
      type: 'info',
    });
    navigate('/login', { replace: true });
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F5F7FB] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E3E8F0] rounded-xl px-6 py-5 flex items-center gap-3 text-sm text-[#182230]">
          <Loader2 className="w-5 h-5 animate-spin text-[#3867E8] shrink-0" aria-hidden="true" />
          <span>در حال بررسی نشست کاربری...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex">
      {/* Right-aligned Midnight Navy Sidebar (start side in RTL) */}
      <Sidebar profile={profile} onLogout={() => setLogoutModalOpen(true)} />

      {/* Mobile Navigation Drawer */}
      <MobileNavigation
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        profile={profile}
        onLogout={() => setLogoutModalOpen(true)}
      />

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <Topbar
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onLogout={() => setLogoutModalOpen(true)}
        />
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <Outlet />
        </main>
      </div>

      <ConfirmationDialog
        open={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={handleConfirmLogout}
        title="خروج از حساب کاربری"
        description="آیا از خروج از پنل مدیریت اعضای پیوند اطمینان دارید؟"
        confirmLabel="خروج از حساب"
        cancelLabel="بازگشت"
        variant="danger"
      />
    </div>
  );
}
