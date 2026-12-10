import { describe, expect, it } from "vitest";

import { THEME_STORAGE_KEY, nextThemePref, readThemePref, resolveTheme } from "@/lib/theme";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe("readThemePref", () => {
  it("defaults to light (paper) when nothing or something unknown is stored", () => {
    expect(readThemePref(memoryStorage())).toBe("light");
    expect(readThemePref(memoryStorage({ [THEME_STORAGE_KEY]: "sepia" }))).toBe("light");
  });

  it("returns a stored light, dark or system choice", () => {
    expect(readThemePref(memoryStorage({ [THEME_STORAGE_KEY]: "light" }))).toBe("light");
    expect(readThemePref(memoryStorage({ [THEME_STORAGE_KEY]: "dark" }))).toBe("dark");
    expect(readThemePref(memoryStorage({ [THEME_STORAGE_KEY]: "system" }))).toBe("system");
  });

  it("survives storage that throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    expect(readThemePref(broken)).toBe("light");
  });
});

describe("resolveTheme", () => {
  it("follows the OS only when the choice is system", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

describe("nextThemePref", () => {
  it("flips to the opposite of what is showing", () => {
    expect(nextThemePref("dark")).toBe("light");
    expect(nextThemePref("light")).toBe("dark");
  });
});
