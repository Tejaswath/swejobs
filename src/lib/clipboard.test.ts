import { afterEach, describe, expect, it, vi } from "vitest";

import { copyText } from "@/lib/clipboard";

function stubClipboard(writeText: (value: string) => Promise<void>) {
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("copyText", () => {
  it("uses the Clipboard API when it works", async () => {
    const writeText = vi.fn(async () => undefined);
    stubClipboard(writeText);
    await expect(copyText("hello")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("hello");
  });

  it("falls back to a selected text area when the Clipboard API is blocked", async () => {
    stubClipboard(async () => {
      throw new Error("Write permission denied");
    });
    let copied = "";
    const exec = vi.fn(() => {
      copied = (document.activeElement as HTMLTextAreaElement | null)?.value ?? "";
      return true;
    });
    Object.defineProperty(document, "execCommand", { configurable: true, value: exec });
    await expect(copyText("Prepare my application")).resolves.toBe(true);
    expect(exec).toHaveBeenCalledWith("copy");
    expect(copied).toBe("Prepare my application");
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("says so when nothing can copy", async () => {
    stubClipboard(async () => {
      throw new Error("Write permission denied");
    });
    Object.defineProperty(document, "execCommand", { configurable: true, value: () => false });
    await expect(copyText("x")).resolves.toBe(false);
  });
});
