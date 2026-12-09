import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ title, description = '', type = 'info', duration = 4200 }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, title, description, type }]);
      if (duration > 0) {
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, duration);
      }
      return id;
    },
    []
  );

  const iconMap = {
    success: <CheckCircle2 className="w-5 h-5 text-[#159B76] shrink-0" />,
    warning: <AlertTriangle className="w-5 h-5 text-[#E6A23C] shrink-0" />,
    error: <XCircle className="w-5 h-5 text-[#D9534F] shrink-0" />,
    info: <Info className="w-5 h-5 text-[#3867E8] shrink-0" />,
  };

  const borderMap = {
    success: 'border-[#159B76]/30',
    warning: 'border-[#E6A23C]/40',
    error: 'border-[#D9534F]/35',
    info: 'border-[#3867E8]/30',
  };

  return (
    <ToastContext.Provider value={{ showToast, removeToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-5 end-5 z-50 flex flex-col gap-2.5 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto bg-white border ${borderMap[toast.type] || 'border-[#E3E8F0]'} rounded-lg shadow-md p-3.5 flex items-start gap-3 transition-all`}
          >
            {iconMap[toast.type] || iconMap.info}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#182230]">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="بستن اعلان"
              className="text-[#64748B] hover:text-[#182230] p-0.5 rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
