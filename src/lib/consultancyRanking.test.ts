import { describe, expect, it } from "vitest";

import type { Consultancy } from "./consultancies";
import { buildConsultancyRows, rankConsultancyJobs, type ConsultancyJob } from "./consultancyRanking";

const NOW = new Date("2026-12-09T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

function job(id: string, over: Partial<ConsultancyJob> = {}): ConsultancyJob {
  return {
    id,
    headline: `Developer ${id}`,
    headline_en: null,
    lang: "en",
    company_canonical: "hiq",
    employer_name: "HiQ",
    published_at: daysAgo(3),
    application_deadline: null,
    source_url: `https://example.com/${id}`,
    municipality: "Stockholm",
    career_stage: "junior",
    career_stage_confidence: 0.9,
    years_required_min: null,
    is_grad_program: false,
    swedish_required: false,
    citizenship_required: false,
    security_clearance_required: false,
    ...over,
  };
}

const ENTRY = (key: string, canonicals: string[]): Consultancy => ({
  key,
  name: key.toUpperCase(),
  canonicals,
  careersUrl: `https://${key}.example.com`,
  verifiedAt: "2026-12-09",
});

describe("rankConsultancyJobs", () => {
  it("puts open-to-you jobs before restricted ones", () => {
    const ranked = rankConsultancyJobs([job("swedish", { swedish_required: true }), job("open")], NOW);
    expect(ranked.map((item) => item.job.id)).toEqual(["open", "swedish"]);
    expect(ranked[1].restricted).toBe(true);
  });

  it("ranks graduate over junior over unknown level", () => {
    const ranked = rankConsultancyJobs(
      [job("unknown", { career_stage: "unknown" }), job("junior"), job("grad", { is_grad_program: true })],
      NOW,
    );
    expect(ranked.map((item) => item.job.id)).toEqual(["grad", "junior", "unknown"]);
  });

  it("never lets an old graduate ad outrank this week's junior role", () => {
    const ranked = rankConsultancyJobs([job("old-grad", { is_grad_program: true, published_at: daysAgo(90) }), job("fresh-junior")], NOW);
    expect(ranked.map((item) => item.job.id)).toEqual(["fresh-junior", "old-grad"]);
  });

  it("hides senior roles entirely", () => {
    const ranked = rankConsultancyJobs([job("senior", { career_stage: "senior", headline: "Senior developer" }), job("ok")], NOW);
    expect(ranked.map((item) => item.job.id)).toEqual(["ok"]);
  });

  it("orders by freshness within a level, and a close deadline breaks ties", () => {
    const ranked = rankConsultancyJobs(
      [
        job("old", { published_at: daysAgo(20) }),
        job("week", { published_at: daysAgo(3) }),
        job("week-closing", { published_at: daysAgo(4), application_deadline: daysAgo(-3).slice(0, 10) }),
        job("today", { published_at: daysAgo(0) }),
      ],
      NOW,
    );
    expect(ranked.map((item) => item.job.id)).toEqual(["today", "week-closing", "week", "old"]);
  });
});

describe("buildConsultancyRows", () => {
  it("groups jobs by firm, ranks firms by their best job and keeps firms with no jobs", () => {
    const rows = buildConsultancyRows(
      [ENTRY("hiq", ["hiq"]), ENTRY("knowit", ["knowit"]), ENTRY("cgi", ["cgi"])],
      [
        job("h1", { company_canonical: "hiq", published_at: daysAgo(10) }),
        job("k1", { company_canonical: "knowit", published_at: daysAgo(0) }),
        job("k2", { company_canonical: "knowit", swedish_required: true }),
      ],
      NOW,
    );
    expect(rows.map((row) => row.entry.key)).toEqual(["knowit", "hiq", "cgi"]);
    expect(rows[0].openCount).toBe(1);
    expect(rows[0].jobs).toHaveLength(2);
    expect(rows[2].best).toBeNull();
  });

  it("moves firms you already contacted to the end", () => {
    const rows = buildConsultancyRows(
      [ENTRY("hiq", ["hiq"]), ENTRY("knowit", ["knowit"])],
      [job("h1", { company_canonical: "hiq", published_at: daysAgo(0) }), job("k1", { company_canonical: "knowit" })],
      NOW,
      new Set(["HIQ".toLowerCase()]),
    );
    expect(rows.map((row) => row.entry.key)).toEqual(["knowit", "hiq"]);
    expect(rows[1].contacted).toBe(true);
  });
});
