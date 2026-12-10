/** Light / dark / system theme preference. The same key is read by the inline script in index.html. */
export type ThemePref = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "swejobs-theme";

type ReadableStorage = Pick<Storage, "getItem">;

/** Light (paper) unless you chose dark or "follow the system". */
export function readThemePref(storage: ReadableStorage): ThemePref {
  try {
    const value = storage.getItem(THEME_STORAGE_KEY);
    return value === "dark" || value === "system" ? value : "light";
  } catch {
    return "light";
  }
}

export function resolveTheme(pref: ThemePref, systemPrefersDark: boolean): ResolvedTheme {
  if (pref === "system") return systemPrefersDark ? "dark" : "light";
  return pref;
}

export function nextThemePref(current: ResolvedTheme): ThemePref {
  return current === "dark" ? "light" : "dark";
}
