import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'peyvand-theme';
const ThemeContext = createContext(null);

export const THEMES = [
  {
    id: 'light',
    name: 'کلاسیک پیوند',
    modeLabel: 'روشن',
    isDark: false,
    swatches: ['#152238', '#3867E8', '#19A995'],
  },
  {
    id: 'dark',
    name: 'شب سرمه‌ای',
    modeLabel: 'تاریک',
    isDark: true,
    swatches: ['#0B1220', '#3867E8', '#3FD1BC'],
  },
  {
    id: 'emerald',
    name: 'زمردی',
    modeLabel: 'روشن',
    isDark: false,
    swatches: ['#0D2B24', '#059669', '#14B8A6'],
  },
  {
    id: 'sunset',
    name: 'غروب کهربایی',
    modeLabel: 'روشن',
    isDark: false,
    swatches: ['#2A1A16', '#D97706', '#EA580C'],
  },
  {
    id: 'obsidian',
    name: 'آبسیدین بنفش',
    modeLabel: 'تاریک',
    isDark: true,
    swatches: ['#0E0B1A', '#7C3AED', '#A78BFA'],
  },
];

const THEME_MAP = Object.fromEntries(THEMES.map((t) => [t.id, t]));
const DARK_THEME_IDS = new Set(THEMES.filter((t) => t.isDark).map((t) => t.id));

function getInitialTheme() {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && THEME_MAP[saved]) return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    const isDark = DARK_THEME_IDS.has(theme);
    root.classList.toggle('dark', isDark);
    root.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const setTheme = useCallback((nextTheme) => {
    if (THEME_MAP[nextTheme]) {
      setThemeState(nextTheme);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (DARK_THEME_IDS.has(prev) ? 'light' : 'dark'));
  }, []);

  const cycleTheme = useCallback(() => {
    setThemeState((prev) => {
      const idx = THEMES.findIndex((t) => t.id === prev);
      return THEMES[(idx + 1) % THEMES.length].id;
    });
  }, []);

  const value = useMemo(
    () => ({
      theme,
      themes: THEMES,
      themeMeta: THEME_MAP[theme] || THEMES[0],
      isDark: DARK_THEME_IDS.has(theme),
      setTheme,
      toggleTheme,
      cycleTheme,
    }),
    [theme, setTheme, toggleTheme, cycleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
