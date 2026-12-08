import { beforeEach, describe, expect, it } from "vitest";

import { clearPendingSecret, pendingSecret } from "./outreachSecret";

describe("pendingSecret", () => {
  beforeEach(() => localStorage.clear());

  it("returns the same secret every time until it is saved", () => {
    const first = pendingSecret();
    expect(first).toMatch(/^[0-9a-f]{36}$/);
    expect(pendingSecret()).toBe(first);
  });

  it("makes a new one after the saved secret is cleared", () => {
    const first = pendingSecret();
    clearPendingSecret();
    expect(pendingSecret()).not.toBe(first);
  });
});
