import type { ThemeMode } from "./types";

const KEY = "relay-theme";

export function readStoredTheme(): ThemeMode | null {
  const value = localStorage.getItem(KEY);
  return value === "light" || value === "dark" ? value : null;
}

export function systemTheme(): ThemeMode {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(theme: ThemeMode): void {
  document.documentElement.dataset.theme = theme;
}

export function persistTheme(theme: ThemeMode): void {
  localStorage.setItem(KEY, theme);
  applyTheme(theme);
}

export function bootTheme(): ThemeMode {
  const stored = readStoredTheme();
  if (stored) {
    applyTheme(stored);
    return stored;
  }
  document.documentElement.removeAttribute("data-theme");
  return systemTheme();
}
