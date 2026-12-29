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

describe("suitabilityScore hard requirements", () => {
  const now = new Date("2026-12-15T00:00:00Z");
  // EPAM "AI Solution Engineer": great keyword overlap, but the ad asks for five years and C#/.NET.
  const epamLike = {
    is_target_role: true,
    role_family_confidence: 0.9,
    career_stage: "unknown",
    career_stage_confidence: 0.2,
    published_at: "2026-12-14T00:00:00Z",
    application_deadline: "2027-01-13T00:00:00Z",
  };
  const goodContext = { atsMatch: 80, profileLocationBoost: 6, profileHeadlineBoost: 6, now };

  it("never calls a job Strong when the ad asks for five years", () => {
    const result = suitabilityScore({ ...epamLike, years_required_min: 5 }, goodContext);
    expect(result.label).toBe("Stretch");
    expect(result.reasons[0]).toBe("Asks for 5+ years of experience");
  });

  it("treats three or four years as a stretch too", () => {
    expect(suitabilityScore({ ...epamLike, years_required_min: 3 }, goodContext).label).toBe("Stretch");
  });

  it("marks a confident senior stage as a stretch whatever the keyword match", () => {
    const result = suitabilityScore({ ...epamLike, career_stage: "senior", career_stage_confidence: 0.9 }, goodContext);
    expect(result.label).toBe("Stretch");
    expect(result.reasons[0]).toBe("Senior role");
  });

  it("marks a senior title as a stretch even when the stage is unsure", () => {
    expect(suitabilityScore({ ...epamLike, headline: "Senior Backend Engineer" }, goodContext).label).toBe("Stretch");
  });

  it("keeps Swedish-required ads below Strong and says why", () => {
    const result = suitabilityScore({ ...epamLike, swedish_required: true }, goodContext);
    expect(result.label).not.toBe("Strong");
    expect(result.reasons).toContain("Swedish required");
  });

  it("ranks an ad that asks for 0-2 years above the same ad with no stated years", () => {
    const stated = suitabilityScore({ ...epamLike, years_required_min: 1 }, goodContext).score;
    const unstated = suitabilityScore({ ...epamLike, years_required_min: null }, goodContext).score;
    expect(stated).toBeGreaterThan(unstated);
  });

  it("still calls a junior AI role with a good match Strong", () => {
    const result = suitabilityScore(
      { ...epamLike, career_stage: "junior", career_stage_confidence: 0.9, years_required_min: 1 },
      goodContext,
    );
    expect(result.label).toBe("Strong");
  });
});

describe("missing core language", () => {
  const now = new Date("2026-12-29T00:00:00Z");
  const good = { is_target_role: true, role_family_confidence: 0.95, career_stage: "junior", career_stage_confidence: 0.9, published_at: "2026-12-28T00:00:00Z" };
  const context = { atsMatch: 85, now };

  it("caps a job at Possible when none of its languages are on the CV", () => {
    const result = suitabilityScore(good, { ...context, missingLanguages: ["c#"] });
    expect(result.label).toBe("Possible");
    expect(result.reasons[0]).toBe("Needs C#, not on your CV");
  });

  it("is a stretch when the title itself names the language", () => {
    const result = suitabilityScore({ ...good, headline: "Junior C++ Developer" }, { ...context, missingLanguages: ["c++"] });
    expect(result.label).toBe("Stretch");
  });

  it("changes nothing when the CV covers a language", () => {
    expect(suitabilityScore(good, { ...context, missingLanguages: [] }).label).toBe("Strong");
  });
});
