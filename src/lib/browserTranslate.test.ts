import { afterEach, describe, expect, it, vi } from "vitest";

import { resetTranslatorCache, translateText, translatorAvailability } from "./browserTranslate";

function installFakeTranslator(availability = "available") {
  const translate = vi.fn(async (text: string) => `EN(${text})`);
  const create = vi.fn(async () => ({ translate }));
  (globalThis as Record<string, unknown>).Translator = { availability: vi.fn(async () => availability), create };
  return { translate, create };
}

afterEach(() => {
  delete (globalThis as Record<string, unknown>).Translator;
  resetTranslatorCache();
});

describe("translatorAvailability", () => {
  it("is unavailable when the browser has no built-in translator", async () => {
    expect(await translatorAvailability("sv", "en")).toBe("unavailable");
  });

  it("reports what Chrome says", async () => {
    installFakeTranslator("downloadable");
    expect(await translatorAvailability("sv", "en")).toBe("downloadable");
  });
});

describe("translateText", () => {
  it("translates each line and keeps blank lines", async () => {
    const { translate } = installFakeTranslator();
    expect(await translateText("Hej\n\nVi söker\n", "sv", "en")).toBe("EN(Hej)\n\nEN(Vi söker)\n");
    expect(translate).toHaveBeenCalledTimes(2);
  });

  it("creates the translator once per language pair", async () => {
    const { create } = installFakeTranslator();
    await translateText("Hej", "sv", "en");
    await translateText("Tack", "sv", "en");
    expect(create).toHaveBeenCalledTimes(1);
  });
});
