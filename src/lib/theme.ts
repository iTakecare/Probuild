export type ThemePreference = "dark" | "light" | "system";

export const THEME_STORAGE_KEY = "pb_theme";
export const THEME_COOKIE_KEY = "pb_theme";

export function normalizeThemePreference(value: unknown): ThemePreference | null {
  if (value === "dark" || value === "light" || value === "system") return value;
  return null;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function getStoredThemePreference(): ThemePreference | null {
  if (typeof window === "undefined") return null;

  try {
    const fromStorage = normalizeThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
    if (fromStorage) return fromStorage;
  } catch {
    // ignore
  }

  const fromCookie = normalizeThemePreference(readCookie(THEME_COOKIE_KEY));
  return fromCookie || null;
}

export function setStoredThemePreference(pref: ThemePreference) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // ignore
  }

  try {
    document.cookie = `${THEME_COOKIE_KEY}=${encodeURIComponent(pref)}; Path=/; Max-Age=31536000; SameSite=Lax`;
  } catch {
    // ignore
  }
}

export function applyThemePreference(pref: ThemePreference) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.remove("dark", "light");

  if (pref === "dark") root.classList.add("dark");
  else if (pref === "light") root.classList.add("light");
  // system => no explicit class; CSS prefers-color-scheme applies.
}

