import { describe, expect, it } from "vitest";

import { compareByExperience, eligibilityNote, experienceLabel, experienceTier, experienceTierFromRow, joinLabels } from "./experienceTier";

describe("experienceTier", () => {
  it("puts no-experience and graduate roles first", () => {
    expect(experienceTier({ years_required_min: 0 })).toBe(0);
    expect(experienceTier({ career_stage: "graduate" })).toBe(0);
    expect(experienceTier({ career_stage: "trainee" })).toBe(0);
    expect(experienceTier({ is_grad_program: true })).toBe(0);
  });

  it("puts junior and 1-2 year roles next", () => {
    expect(experienceTier({ career_stage: "junior" })).toBe(1);
    expect(experienceTier({ years_required_min: 1 })).toBe(1);
    expect(experienceTier({ years_required_min: 2, career_stage: "unknown" })).toBe(1);
  });

  it("keeps roles that don't say in the middle", () => {
    expect(experienceTier({ career_stage: "unknown", years_required_min: null })).toBe(2);
    expect(experienceTier({})).toBe(2);
  });

  it("marks senior, mid-level and 3+ year roles as not junior", () => {
    expect(experienceTier({ career_stage: "senior" })).toBe(3);
    expect(experienceTier({ career_stage: "mid" })).toBe(3);
    expect(experienceTier({ career_stage: "junior", years_required_min: 3 })).toBe(3);
    expect(experienceTier({ headline: "Senior Software Engineer", career_stage: "unknown" })).toBe(3);
  });
});

describe("experienceLabel", () => {
  it("names the junior tiers only", () => {
    expect(experienceLabel(0)).toBe("No experience");
    expect(experienceLabel(1)).toBe("0–2 yrs");
    expect(experienceLabel(2)).toBeNull();
    expect(experienceLabel(3)).toBeNull();
  });
});

describe("compareByExperience", () => {
  it("orders tiers ascending", () => {
    const rows = [{ career_stage: "unknown" }, { years_required_min: 0 }, { career_stage: "junior" }];
    expect(rows.sort(compareByExperience).map((row) => experienceTier(row))).toEqual([0, 1, 2]);
  });
});

describe("experienceTierFromRow", () => {
  it("treats a missing years requirement as unknown, not as zero years", () => {
    expect(experienceTierFromRow({ headline: "Backend Engineer", career_stage: "unknown", years_required_min: null })).toBe(2);
    expect(experienceTierFromRow({ headline: "Backend Engineer", career_stage: null })).toBe(2);
    expect(experienceTierFromRow({ headline: "Backend Engineer", years_required_min: "" })).toBe(2);
  });

  it("reads real values from untyped database rows", () => {
    expect(experienceTierFromRow({ headline: "Graduate", years_required_min: 0 })).toBe(0);
    expect(experienceTierFromRow({ headline: "Dev", years_required_min: "2" })).toBe(1);
    expect(experienceTierFromRow({ headline: "Dev", career_stage: "junior", is_grad_program: false })).toBe(1);
    expect(experienceTierFromRow({ headline: "Dev", years_required_min: 5 })).toBe(3);
  });
});

describe("eligibilityNote", () => {
  it("flags internships the pipeline tagged intern:check", () => {
    expect(eligibilityNote({ reason_codes: ["role_family_matched", "intern:check"] })).toBe("Check eligibility");
    expect(eligibilityNote({ reason_codes: ["role_family_matched"] })).toBeNull();
    expect(eligibilityNote({})).toBeNull();
  });

  it("joins labels and drops empty ones", () => {
    expect(joinLabels("No experience", "Check eligibility")).toBe("No experience · Check eligibility");
    expect(joinLabels(null, "Check eligibility")).toBe("Check eligibility");
    expect(joinLabels(null, undefined)).toBeNull();
  });
});
