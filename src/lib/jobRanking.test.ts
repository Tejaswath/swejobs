import { describe, expect, it } from "vitest";
import fixtures from "../../tests/fixtures/ranking_cases.json";
import { agePenalty, primarySuitabilityReason, suitabilityScore } from "@/lib/jobRanking";

describe("primarySuitabilityReason", () => {
  it("skips the generic software-role fallback when a specific reason exists", () => {
    const result = suitabilityScore(
      {
        is_target_role: true,
        career_stage: "junior",
        career_stage_confidence: 0.9,
        role_family_confidence: 0.95,
      },
      { atsMatch: 72 },
    );
    expect(primarySuitabilityReason(result)).not.toBe("Relevant software role");
    expect(primarySuitabilityReason(result)).toMatch(/resume match|Title matches|Early-career/i);
  });
});

describe("suitabilityScore labels", () => {
  it("reserves Strong for higher scores after threshold tuning", () => {
    const midHigh = suitabilityScore(
      {
        is_target_role: true,
        career_stage: "graduate",
        career_stage_confidence: 0.9,
        role_family_confidence: 0.95,
      },
      { atsMatch: 5, now: new Date("2026-06-14T00:00:00Z") },
    );
    expect(midHigh.score).toBeGreaterThanOrEqual(55);
    expect(midHigh.score).toBeLessThan(78);
    expect(midHigh.label).toBe("Possible");
  });
});

describe("suitability ranking invariants", () => {
  for (const fixture of fixtures) {
    it(fixture.name, () => {
      const { ats_match: betterMatch, quality_band: betterBand, watched: betterWatched, ...better } = fixture.better;
      const { ats_match: worseMatch, quality_band: worseBand, watched: worseWatched, ...worse } = fixture.worse;
      const betterScore = suitabilityScore(better, {
        atsMatch: betterMatch,
        qualityBand: betterBand,
        watched: betterWatched,
        now: new Date("2026-06-14T00:00:00Z"),
      }).score;
      const worseScore = suitabilityScore(worse, {
        atsMatch: worseMatch,
        qualityBand: worseBand,
        watched: worseWatched,
        now: new Date("2026-06-14T00:00:00Z"),
      }).score;
      expect(betterScore).toBeGreaterThan(worseScore);
    });
  }
});

describe("agePenalty", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

  it("leaves postings up to 30 days alone", () => {
    expect(agePenalty(daysAgo(20), null, now)).toBe(0);
  });

  it("penalises long-open postings without a deadline", () => {
    expect(agePenalty(daysAgo(31), null, now)).toBe(-6);
    expect(agePenalty(daysAgo(61), null, now)).toBe(-12);
  });

  it("does not penalise old postings that list a deadline", () => {
    expect(agePenalty(daysAgo(61), "2027-01-10", now)).toBe(0);
  });

  it("ignores a missing publish date", () => {
    expect(agePenalty(null, null, now)).toBe(0);
  });

  it("lowers the recommended score of a two-month-old direct posting", () => {
    const base = { is_target_role: true, is_direct_company_source: true, career_stage: "unknown", role_family_confidence: 0.95 };
    const old = suitabilityScore({ ...base, published_at: daysAgo(61) }, { now });
    const stale20 = suitabilityScore({ ...base, published_at: daysAgo(20) }, { now });
    expect(stale20.score - old.score).toBe(12);
  });

  it("explains a strong title match in plain words", () => {
    const result = suitabilityScore({ is_target_role: true, role_family_confidence: 0.95 }, { now });
    expect(result.reasons).toContain("Title matches your target roles");
    expect(result.reasons).not.toContain("Strong title signal");
  });
});
