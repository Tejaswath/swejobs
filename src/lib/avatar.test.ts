import { describe, expect, it } from "vitest";

import { avatarHue, companyInitials } from "@/lib/avatar";

describe("companyInitials", () => {
  it("uses the first letters of the first two words, ignoring legal suffixes", () => {
    expect(companyInitials("Agile Resources AB")).toBe("AR");
    expect(companyInitials("Spotify")).toBe("S");
    expect(companyInitials("Volvo Cars Sverige AB")).toBe("VC");
  });

  it("falls back to a question mark for empty names", () => {
    expect(companyInitials("")).toBe("?");
    expect(companyInitials("   ")).toBe("?");
  });
});

describe("avatarHue", () => {
  it("is stable for the same name and within 0-359", () => {
    expect(avatarHue("Klarna")).toBe(avatarHue("Klarna"));
    for (const name of ["Klarna", "Spotify", "King", "", "Ericsson AB"]) {
      const hue = avatarHue(name);
      expect(hue).toBeGreaterThanOrEqual(0);
      expect(hue).toBeLessThan(360);
    }
  });

  it("spreads different names across hues", () => {
    const hues = new Set(["Klarna", "Spotify", "King", "Ericsson", "Volvo", "Arm", "Sinch", "Tink"].map(avatarHue));
    expect(hues.size).toBeGreaterThanOrEqual(5);
  });
});
