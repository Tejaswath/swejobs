import { describe, expect, it } from "vitest";

import { getErrorMessage } from "@/lib/errors";

describe("getErrorMessage", () => {
  it("reads Supabase and function errors, which are plain objects, not Error", () => {
    expect(getErrorMessage({ message: "duplicate key value", details: "Key (user_id) exists" })).toBe("duplicate key value Key (user_id) exists");
    expect(getErrorMessage({ context: { status: 500 } })).toBe("Something went wrong.");
    expect(String({})).toBe("[object Object]");
  });
});
