import { describe, expect, it } from "vitest";

import { readSearchDeadline } from "@/lib/searchDeadline";

describe("readSearchDeadline", () => {
  it("reads a YYYY-MM-DD date from the account's own settings", () => {
    expect(readSearchDeadline({ user_metadata: { search_deadline: "2027-02-15" } })).toBe("2027-02-15");
  });

  it("ignores anything that isn't a real date", () => {
    expect(readSearchDeadline(null)).toBeNull();
    expect(readSearchDeadline({ user_metadata: {} })).toBeNull();
    expect(readSearchDeadline({ user_metadata: { search_deadline: "15 Feb" } })).toBeNull();
    expect(readSearchDeadline({ user_metadata: { search_deadline: "2027-02-31" } })).toBeNull();
    expect(readSearchDeadline({ user_metadata: { search_deadline: 20270215 } })).toBeNull();
  });
});
