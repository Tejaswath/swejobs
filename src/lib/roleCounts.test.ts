import { describe, expect, it } from "vitest";

import { exploreCountLabel, landingCountLabel } from "@/lib/roleCounts";

describe("one count, said the same way everywhere", () => {
  it("landing: roles you can apply to, out of everything scanned", () => {
    expect(landingCountLabel({ eligible: 511, scanned: 1243 })).toBe("511 roles you can apply to · from 1,243 scanned");
    expect(landingCountLabel({ eligible: 1, scanned: 1 })).toBe("1 role you can apply to · from 1 scanned");
  });

  it("landing: no number while loading or when the count failed", () => {
    expect(landingCountLabel(undefined)).toBe("Open roles");
    expect(landingCountLabel({ eligible: 0, scanned: 0 })).toBe("Open roles");
  });

  it("explore: what your filters show, out of the same total the landing page gives", () => {
    expect(exploreCountLabel(88, 511)).toBe("88 of 511 roles you can apply to");
    expect(exploreCountLabel(511, 511)).toBe("511 roles you can apply to");
    expect(exploreCountLabel(1, 1)).toBe("1 role you can apply to");
    expect(exploreCountLabel(0, 511)).toBe("0 of 511 roles you can apply to");
  });

  it("explore: plain count when the total is unknown or filters were loosened past it", () => {
    expect(exploreCountLabel(88, undefined)).toBe("88 roles");
    expect(exploreCountLabel(600, 511)).toBe("600 roles");
    expect(exploreCountLabel(1, undefined)).toBe("1 role");
    expect(exploreCountLabel(1500, undefined)).toBe("1,500 roles");
  });
});
