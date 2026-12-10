import { describe, expect, it } from "vitest";

import { landingCopy, landingPicks, landingTags } from "@/lib/landing";

describe("landingCopy", () => {
  it("puts today's count in the subhead and the button", () => {
    expect(landingCopy(1234)).toEqual({
      subhead: "1,234 open roles today. None require Swedish, citizenship or clearance; roles that might are marked. Checked every 3 hours.",
      cta: "Browse 1,234 roles",
    });
  });

  it("says role, not roles, for one", () => {
    expect(landingCopy(1)).toEqual({
      subhead: "1 open role today. None require Swedish, citizenship or clearance; roles that might are marked. Checked every 3 hours.",
      cta: "Browse 1 role",
    });
  });

  it("leaves the number out while it's loading or missing", () => {
    for (const count of [undefined, 0, -3, Number.NaN]) {
      expect(landingCopy(count)).toEqual({
        subhead: "None require Swedish, citizenship or clearance; roles that might are marked. Checked every 3 hours.",
        cta: "Browse roles",
      });
    }
  });
});

describe("landingTags", () => {
  const now = new Date(2026, 11, 10, 12);

  it("lists experience, place and a near deadline as plain text, the deadline in amber", () => {
    expect(
      landingTags({ career_stage: "graduate", municipality: "Stockholm", remote_flag: false, application_deadline: "2026-12-12" }, now),
    ).toEqual([
      { key: "level", label: "No experience" },
      { key: "where", label: "Stockholm" },
      { key: "deadline", label: "Closes Sat", tone: "soon" },
    ]);
  });

  it("says Remote for remote roles and skips what it doesn't know", () => {
    expect(landingTags({ career_stage: "unknown", municipality: null, remote_flag: true, application_deadline: null }, now)).toEqual([
      { key: "where", label: "Remote" },
    ]);
  });

  it("only mentions deadlines inside a week, counted from now", () => {
    expect(landingTags({ career_stage: "junior", municipality: "Lund", application_deadline: "2026-12-18" }, new Date(2026, 11, 1))).toEqual([
      { key: "level", label: "0–2 yrs" },
      { key: "where", label: "Lund" },
    ]);
    expect(landingTags({ career_stage: "junior", municipality: "Lund", remote_flag: null, application_deadline: "2027-01-20" }, now)).toEqual([
      { key: "level", label: "0–2 yrs" },
      { key: "where", label: "Lund" },
    ]);
  });
});

describe("landingPicks", () => {
  it("keeps senior and mid-level roles off the front page and shows five", () => {
    const jobs = [
      { id: 1, headline: "Senior Backend Engineer", career_stage: "unknown" },
      { id: 2, headline: "Developer", career_stage: "mid" },
      ...[3, 4, 5, 6, 7, 8].map((id) => ({ id, headline: "Software Engineer", career_stage: "junior" })),
    ];
    expect(landingPicks(jobs).map((job) => job.id)).toEqual([3, 4, 5, 6, 7]);
  });
});

describe("landingPicks and country", () => {
  it("puts Swedish roles first, since the headline promises Sweden, and fills with other Nordic ones", () => {
    const jobs = [
      { id: 1, headline: "Developer", career_stage: "junior", reason_codes: ["country:NO"] },
      { id: 2, headline: "Developer", career_stage: "junior", reason_codes: ["country:SE"] },
      { id: 3, headline: "Developer", career_stage: "junior", reason_codes: [] },
      { id: 4, headline: "Developer", career_stage: "junior", reason_codes: ["country:DK"] },
    ];
    expect(landingPicks(jobs).map((job) => job.id)).toEqual([2, 3, 1, 4]);
  });
});

