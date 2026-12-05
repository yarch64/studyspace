import { create } from "zustand";

type Theme = "dark" | "light";

const STORAGE_KEY = "studyspace-theme";

function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

function initialTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === "dark" || stored === "light") {
    return stored;
  }
  return "dark";
}

interface ThemeState {
  theme: Theme;
  toggle: () => void;
}

const theme = initialTheme();
applyTheme(theme);

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme,
  toggle: () => {
    const next: Theme = get().theme === "dark" ? "light" : "dark";
    localStorage.setItem(STORAGE_KEY, next);
    applyTheme(next);
    set({ theme: next });
  },
}));
