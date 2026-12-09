import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="bg-white border border-[#E3E8F0] rounded-xl py-16 px-6 text-center max-w-lg mx-auto my-8">
      <div className="w-12 h-12 mx-auto rounded-xl bg-[#F5F7FB] border border-[#E3E8F0] flex items-center justify-center text-[#3867E8]">
        <Compass className="w-6 h-6" />
      </div>
      <p className="mt-4 text-xs font-numeric font-semibold text-[#3867E8]">404</p>
      <h1 className="mt-1 text-xl font-bold text-[#182230]">صفحه مورد نظر یافت نشد</h1>
      <p className="mt-2 text-sm text-[#64748B] leading-relaxed">
        مسیر واردشده در پنل اعضای پیوند وجود ندارد یا جابه‌جا شده است.
      </p>
      <Link
        to="/"
        className="mt-6 h-10 px-5 rounded-lg bg-[#3867E8] hover:bg-[#2c55cc] text-white text-sm font-medium inline-flex items-center transition-colors"
      >
        بازگشت به داشبورد عضو
      </Link>
    </div>
  );
}
