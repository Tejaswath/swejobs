import { describe, expect, it } from "vitest";

import { FLAGGED_CODES, adLanguageLabel, isFlagged, jobFlags, roleKindLabel } from "@/lib/jobFlags";

describe("job flags from the pipeline's reason codes", () => {
  it("names the check you should make before applying", () => {
    expect(jobFlags(["lang:sv", "role_family_matched"])).toEqual([
      { code: "lang:sv", label: "Check: may need Swedish", title: "The ad is written in Swedish. It doesn't say Swedish is required, but it may be." },
    ]);
    expect(jobFlags(["check:clearance"]).map((flag) => flag.label)).toEqual(["Check: may need clearance"]);
    expect(jobFlags(["check:clearance", "lang:sv"]).map((flag) => flag.code)).toEqual(["lang:sv", "check:clearance"]);
    expect(jobFlags(["check:remote_employer"]).map((flag) => flag.label)).toEqual(["Check: remote employer"]);
  });

  it("is quiet for clean roles and missing data", () => {
    expect(jobFlags(["language_matched"])).toEqual([]);
    expect(jobFlags(null)).toEqual([]);
    expect(jobFlags(undefined)).toEqual([]);
    expect(isFlagged(null)).toBe(false);
  });

  it("knows which roles to keep off the landing page and out of top picks", () => {
    expect(isFlagged(["lang:sv"])).toBe(true);
    expect(isFlagged(["check:clearance"])).toBe(true);
    expect(isFlagged(["lang:fi"])).toBe(false);
    expect(isFlagged(["check:remote_employer"])).toBe(true);
    expect(FLAGGED_CODES).toEqual(["lang:sv", "check:clearance", "check:remote_employer"]);
  });

  it("labels the new role kinds", () => {
    expect(roleKindLabel(["kind:solutions"])).toBe("Solutions role");
    expect(roleKindLabel(["kind:product"])).toBe("Product role");
    expect(roleKindLabel(["role_family_matched"])).toBeNull();
    expect(roleKindLabel(null)).toBeNull();
  });
});

describe("adLanguageLabel", () => {
  it("trusts what the ad is written in over the source's language field", () => {
    expect(adLanguageLabel("en", ["lang:sv"])).toBe("Swedish");
    expect(adLanguageLabel(null, ["lang:sv"])).toBe("Swedish");
  });

  it("falls back to the source's language, and says nothing when it's unknown", () => {
    expect(adLanguageLabel("en", [])).toBe("English");
    expect(adLanguageLabel("sv", null)).toBe("Swedish");
    expect(adLanguageLabel("mixed", undefined)).toBe("English & Swedish");
    expect(adLanguageLabel(null, [])).toBeNull();
    expect(adLanguageLabel("xx", [])).toBeNull();
  });
});
