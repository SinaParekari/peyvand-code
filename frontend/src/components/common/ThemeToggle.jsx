import React, { useEffect, useRef, useState } from 'react';
import { Check, Moon, Palette, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.jsx';

export default function ThemeToggle({ className = '' }) {
  const { theme, themes, themeMeta, isDark, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="انتخاب پوسته ظاهری"
        aria-haspopup="menu"
        aria-expanded={open}
        title={`پوسته فعلی: ${themeMeta.name}`}
        className="h-9.5 px-2.5 sm:px-3 rounded-xl border border-[#E3E8F0] bg-white hover:bg-[#F5F7FB] hover:border-[#CBD5E1] inline-flex items-center gap-2 text-[#152238] transition-all shrink-0"
      >
        <Palette className="w-4 h-4 text-[#3867E8] shrink-0" />
        <span className="hidden xl:inline text-xs font-semibold whitespace-nowrap">
          {themeMeta.name}
        </span>
        <span className="flex items-center -space-x-1 rtl:space-x-reverse shrink-0" aria-hidden="true">
          {themeMeta.swatches.slice(0, 2).map((color, idx) => (
            <span
              key={idx}
              style={{ backgroundColor: color }}
              className="w-2.5 h-2.5 rounded-full ring-1 ring-white"
            />
          ))}
        </span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="پوسته‌های ظاهری سامانه"
          className="animate-dropdown-in absolute top-11.5 end-0 w-60 bg-white border border-[#E3E8F0] rounded-2xl shadow-[0_16px_40px_-10px_rgba(21,34,56,0.2)] p-2 z-50"
        >
          <div className="px-2.5 py-1.5 mb-1 flex items-center justify-between border-b border-[#E3E8F0]">
            <span className="text-[11px] font-bold text-[#64748B]">انتخاب پوسته</span>
            {isDark ? (
              <Moon className="w-3.5 h-3.5 text-[#3867E8]" aria-hidden="true" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-[#E6A23C]" aria-hidden="true" />
            )}
          </div>

          <div className="space-y-1">
            {themes.map((item) => {
              const active = item.id === theme;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    setTheme(item.id);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-start transition-all ${
                    active
                      ? 'bg-[#3867E8]/10 text-[#3867E8]'
                      : 'text-[#182230] hover:bg-[#F5F7FB]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex items-center -space-x-1 rtl:space-x-reverse shrink-0" aria-hidden="true">
                      {item.swatches.map((color, idx) => (
                        <span
                          key={idx}
                          style={{ backgroundColor: color }}
                          className="w-3.5 h-3.5 rounded-full ring-1 ring-white shadow-2xs"
                        />
                      ))}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{item.name}</p>
                      <p className="text-[10px] text-[#64748B]">{item.modeLabel}</p>
                    </div>
                  </div>
                  {active && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
