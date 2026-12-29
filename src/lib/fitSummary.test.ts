import { describe, expect, it } from "vitest";

import { fitSentence, fitSummary } from "./fitSummary";

const strong = { score: 82, label: "Strong" as const, reasons: ["Relevant software role", "Title matches your target roles", "Strong resume match (72%)"] };

describe("fitSummary", () => {
  it("gives one verdict with its reasons and what's missing", () => {
    const summary = fitSummary({
      suitability: strong,
      ats: { matchedKeywords: ["react", "typescript", "node"], missingKeywords: ["playwright", "ci", "graphql", "rust"] },
      visaTier: "sponsor",
    });
    expect(summary).toEqual({
      label: "Good fit",
      tone: "good",
      reasons: ["title matches", "3 of your skills", "visa sponsor"],
      missing: ["playwright", "ci", "graphql"],
    });
    expect(fitSentence(summary!)).toBe("Good fit: title matches · 3 of your skills · visa sponsor. Missing: playwright, ci, graphql.");
  });

  it("works without a CV: no skills, nothing missing", () => {
    const summary = fitSummary({
      suitability: { score: 60, label: "Possible", reasons: ["Relevant software role", "Early-career fit", "Recently posted"] },
      ats: null,
      visaTier: "unknown",
    });
    expect(summary).toEqual({ label: "Possible fit", tone: "maybe", reasons: ["early-career"], missing: [] });
    expect(fitSentence(summary!)).toBe("Possible fit: early-career.");
  });

  it("says when a role may ask for more experience, and counts one skill in the singular", () => {
    const summary = fitSummary({
      suitability: { score: 40, label: "Stretch", reasons: ["May require more experience"] },
      ats: { matchedKeywords: ["python"], missingKeywords: [] },
      visaTier: "no",
    });
    expect(summary).toEqual({ label: "Stretch", tone: "stretch", reasons: ["1 of your skills", "may need more experience"], missing: [] });
    expect(fitSentence(summary!)).toBe("Stretch: 1 of your skills · may need more experience.");
  });

  it("has nothing to say without a score", () => {
    expect(fitSummary({ suitability: null, ats: null, visaTier: "unknown" })).toBeNull();
  });

  it("ends with a full stop even with no reasons", () => {
    expect(fitSentence({ label: "Possible fit", tone: "maybe", reasons: [], missing: [] })).toBe("Possible fit.");
  });
});

describe("fitSummary keeps to real skills", () => {
  const suitability = strong;

  it("names only the job's own skills as missing or matched, never places, companies or ad words", () => {
    const summary = fitSummary({
      suitability,
      ats: { matchedKeywords: ["python", "docker", "offer"], missingKeywords: ["lund", "axis", "offer", "kubernetes"] },
      visaTier: "unknown",
      skills: ["python", "docker", "kubernetes", "git"],
    });
    expect(summary?.missing).toEqual(["kubernetes"]);
    expect(summary?.reasons).toContain("2 of your skills");
  });

  it("says nothing about skills when the job lists none", () => {
    const summary = fitSummary({ suitability, ats: { matchedKeywords: ["offer"], missingKeywords: ["lund"] }, visaTier: "unknown", skills: [] });
    expect(summary?.missing).toEqual([]);
    expect(summary?.reasons.some((reason) => reason.includes("of your skills"))).toBe(false);
  });
});

describe("fitSummary blockers", () => {
  it("says what stands in the way", () => {
    const summary = fitSummary({
      suitability: { score: 20, label: "Stretch", reasons: ["Asks for 5+ years of experience", "Needs C#, not on your CV", "Relevant software role"] },
      ats: null,
      visaTier: "unknown",
    });
    expect(summary?.reasons).toEqual(["asks for 5+ years of experience", "needs C#, not on your CV"]);
  });
});
