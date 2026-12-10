import { describe, expect, it } from "vitest";

import { compareTopPicks, topPick } from "./topPick";

const junior = { headline: "Junior Backend Developer", career_stage: "junior", lang: "en" };

describe("topPick", () => {
  it("marks a role whose ad offers visa support as a pick", () => {
    const pick = topPick({ ...junior, reason_codes: ["visa:sponsor"], employer_name: "Acme" });
    expect(pick?.reasons.map((reason) => reason.key)).toEqual(["sponsor"]);
    expect(pick?.reasons[0].label).toBe("Sponsors visa");
  });

  it("marks graduate programmes and target companies", () => {
    expect(topPick({ headline: "Graduate Programme 2027", is_grad_program: true, career_stage: "graduate", employer_name: "Acme" })?.reasons[0].key).toBe("grad");
    expect(topPick({ ...junior, company_canonical: "legora", employer_name: "Legora" })?.reasons[0].key).toBe("target");
  });

  it("needs a junior role for a top employer alone to count", () => {
    expect(topPick({ ...junior, company_tier: "A", employer_name: "Nordea" })?.reasons[0].key).toBe("top_company");
    expect(topPick({ headline: "Software Engineer", company_tier: "A", employer_name: "Nordea" })).toBeNull();
  });

  it("never picks senior roles, roles that can't sponsor, or plain roles", () => {
    expect(topPick({ headline: "Senior Engineer", reason_codes: ["visa:sponsor"], employer_name: "Acme" })).toBeNull();
    expect(topPick({ ...junior, company_canonical: "legora", reason_codes: ["visa:no"] })).toBeNull();
    expect(topPick({ ...junior, employer_name: "Acme" })).toBeNull();
    // A new-grad level role isn't a graduate programme.
    expect(topPick({ headline: "Junior developer", career_stage: "graduate", employer_name: "Friday Väst AB" })).toBeNull();
  });

  it("doesn't treat a consultancy's tier as a top employer", () => {
    expect(topPick({ ...junior, company_tier: "A", consultancy_flag: true, employer_name: "Knowit" })).toBeNull();
  });
});

describe("compareTopPicks", () => {
  it("puts picks first, stronger picks before weaker ones", () => {
    const plain = { ...junior, employer_name: "Acme" };
    const tierA = { ...junior, company_tier: "A", employer_name: "Nordea" };
    const sponsor = { ...junior, reason_codes: ["visa:sponsor"], company_canonical: "legora" };
    const sorted = [plain, tierA, sponsor].sort(compareTopPicks);
    expect(sorted).toEqual([sponsor, tierA, plain]);
  });
});
