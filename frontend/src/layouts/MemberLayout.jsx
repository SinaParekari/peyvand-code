import React, { useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import Sidebar, { MobileNavigation } from '../components/layout/Sidebar.jsx';
import Topbar from '../components/layout/Topbar.jsx';
import { ConfirmationDialog } from '../components/common/Modal.jsx';
import { useMemberApp } from '../context/MemberAppContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function MemberLayout() {
  const navigate = useNavigate();
  const { profile, setLoggedOut } = useMemberApp();
  const { showToast } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const handleConfirmLogout = () => {
    setLogoutModalOpen(false);
    setLoggedOut(true);
    showToast({
      title: 'خروج از پنل عضو انجام شد',
      description: 'نشست کاربری شما با موفقیت بسته شد.',
      type: 'info',
    });
    navigate('/login', { replace: true });
  };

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
