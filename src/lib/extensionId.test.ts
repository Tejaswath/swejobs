import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/** Chrome derives an extension's ID from its public key: SHA-256, first 32 hex digits, 0-f mapped to a-p. */
function extensionIdFromKey(base64Key: string): string {
  const hex = createHash("sha256").update(Buffer.from(base64Key, "base64")).digest("hex").slice(0, 32);
  return [...hex].map((digit) => String.fromCharCode(97 + parseInt(digit, 16))).join("");
}

describe("extension ID", () => {
  it("is fixed by the manifest key, matching the Google sign-in redirect allowed in Supabase", () => {
    const manifest = JSON.parse(readFileSync(path.resolve(process.cwd(), "extension/manifest.json"), "utf8")) as { key?: string };
    expect(manifest.key).toBeTruthy();
    expect(extensionIdFromKey(manifest.key!)).toBe("fljpcgbcgfiibdhnmfaackdjhlmhjica");
  });
});
