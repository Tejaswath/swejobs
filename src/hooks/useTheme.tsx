import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { THEME_STORAGE_KEY, readThemePref, resolveTheme, type ResolvedTheme, type ThemePref } from "@/lib/theme";

interface ThemeContextType {
  /** What the user chose. */
  pref: ThemePref;
  /** What is showing right now. */
  theme: ResolvedTheme;
  setPref: (pref: ThemePref) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-color-scheme: dark)").matches;
}

function applyTheme(theme: ResolvedTheme) {
  const root = document.documentElement;
  // Switch every surface at once instead of letting each one animate.
  root.classList.add("theme-switching");
  root.classList.toggle("dark", theme === "dark");
  root.classList.toggle("light", theme === "light");
  window.setTimeout(() => root.classList.remove("theme-switching"), 0);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(() =>
    typeof window === "undefined" ? "system" : readThemePref(window.localStorage),
  );
  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  const theme = resolveTheme(pref, systemDark);

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!media) return;
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setPref = useCallback((next: ThemePref) => {
    setPrefState(next);
    try {
      if (next === "system") window.localStorage.removeItem(THEME_STORAGE_KEY);
      else window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage blocked: the choice still applies for this visit.
    }
  }, []);

  const value = useMemo(() => ({ pref, theme, setPref }), [pref, theme, setPref]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

const FALLBACK: ThemeContextType = { pref: "system", theme: "light", setPref: () => undefined };

/** Outside a provider (isolated component tests) this reports light and ignores changes. */
export function useTheme() {
  return useContext(ThemeContext) ?? FALLBACK;
}
