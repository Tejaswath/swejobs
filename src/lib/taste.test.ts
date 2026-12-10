import { describe, expect, it } from "vitest";

import { buildTaste, roleKinds, STARTING_INTERESTS, tasteMatch, tasteSignalsFromRows } from "./taste";

const NOW = new Date("2026-12-10T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe("roleKinds", () => {
  it("reads the kind of role from the title, English or Swedish", () => {
    expect(roleKinds("Solutions Engineer Associate")).toEqual(["solutions"]);
    expect(roleKinds("Lösningsarkitekt")).toEqual(["solutions"]);
    expect(roleKinds("Associate Product Manager")).toEqual(["product"]);
    expect(roleKinds("Systemtestare")).toEqual(["qa"]);
    expect(roleKinds("Junior mjukvaruutvecklare till SPAZA")).toEqual(["software"]);
  });

  it("keeps several kinds when the title has them", () => {
    expect(roleKinds("Forward Deployed Engineer, AI")).toEqual(expect.arrayContaining(["forward_deployed", "ai"]));
    expect(roleKinds("AI Solutions Engineer")).toEqual(expect.arrayContaining(["ai", "solutions"]));
  });

  it("tells sales roles and product engineers apart from solutions and product management", () => {
    expect(roleKinds("Sales Engineer")).toEqual(["sales"]);
    expect(roleKinds("Account Executive, Nordics")).toEqual(["sales"]);
    expect(roleKinds("Product Engineer")).toEqual(["fullstack"]);
  });

  it("returns nothing for empty titles", () => {
    expect(roleKinds("")).toEqual([]);
    expect(roleKinds(null)).toEqual([]);
  });
});

describe("taste", () => {
  it("starts from the owner's interests before any likes", () => {
    const taste = buildTaste([], NOW);
    expect(tasteMatch({ headline: "AI Engineer" }, taste)).toEqual({ score: STARTING_INTERESTS.ai, reason: "interest", disliked: false });
    expect(tasteMatch({ headline: "Backend Developer" }, taste).reason).toBeNull();
  });

  it("lifts roles like the ones you liked, more when the like is recent", () => {
    const fresh = buildTaste([{ kind: "like", title: "Data Engineer", employer: null, at: daysAgo(1) }], NOW);
    const old = buildTaste([{ kind: "like", title: "Data Engineer", employer: null, at: daysAgo(60) }], NOW);
    const match = tasteMatch({ headline: "Junior Data Engineer" }, fresh);
    expect(match.reason).toBe("liked");
    expect(match.score).toBeCloseTo(3 * 0.5 ** (1 / 30), 5);
    // Two half-lives later a like weighs a quarter: no longer enough on its own.
    expect(tasteMatch({ headline: "Junior Data Engineer" }, old).score).toBeCloseTo(0.75, 5);
    expect(tasteMatch({ headline: "Junior Data Engineer" }, old).reason).toBeNull();
  });

  it("says 'liked' when your own signals add to an interest", () => {
    const taste = buildTaste([{ kind: "apply", title: "Solutions Engineer Associate", employer: "Legora", at: daysAgo(2) }], NOW);
    expect(tasteMatch({ headline: "Solutions Architect", employer_name: "Acme" }, taste).reason).toBe("liked");
  });

  it("likes an employer, not just a kind of role", () => {
    const taste = buildTaste([{ kind: "like", title: "Backend Engineer", employer: "Legora", at: daysAgo(0) }], NOW);
    const match = tasteMatch({ headline: "Frontend Engineer", company_canonical: "legora" }, taste);
    expect(match.reason).toBe("liked");
    expect(match.score).toBeGreaterThanOrEqual(2);
  });

  it("drops a kind of role you keep hiding, but not after one hide", () => {
    const once = buildTaste([{ kind: "hide", title: "QA Engineer", employer: null, at: daysAgo(1) }], NOW);
    expect(tasteMatch({ headline: "Test Engineer" }, once).disliked).toBe(false);
    const twice = buildTaste(
      [
        { kind: "hide", title: "QA Engineer", employer: null, at: daysAgo(1) },
        { kind: "hide", title: "Systemtestare", employer: null, at: daysAgo(3) },
      ],
      NOW,
    );
    expect(tasteMatch({ headline: "Test Automation Engineer" }, twice).disliked).toBe(true);
  });

  it("never learns a dislike for plain software roles from hides", () => {
    const taste = buildTaste(
      [
        { kind: "hide", title: "Systemutvecklare", employer: null, at: daysAgo(1) },
        { kind: "hide", title: "Mjukvaruutvecklare", employer: null, at: daysAgo(1) },
        { kind: "hide", title: "Utvecklare", employer: null, at: daysAgo(1) },
      ],
      NOW,
    );
    expect(tasteMatch({ headline: "Software Developer" }, taste)).toEqual({ score: 0, reason: null, disliked: false });
  });

  it("matches nothing without a taste", () => {
    expect(tasteMatch({ headline: "AI Engineer" }, null)).toEqual({ score: 0, reason: null, disliked: false });
  });

  it("ignores signals with dates in the future or no title", () => {
    const taste = buildTaste(
      [
        { kind: "like", title: "Mobile Developer", employer: null, at: "2027-06-01T00:00:00Z" },
        { kind: "like", title: null, employer: null, at: daysAgo(1) },
      ],
      NOW,
    );
    // A future date counts as now (no boost beyond a fresh like); a missing title adds nothing.
    expect(tasteMatch({ headline: "iOS Developer" }, taste).score).toBeCloseTo(3, 5);
  });
});

describe("tasteSignalsFromRows", () => {
  it("turns likes, hides and applications into signals, and collects liked jobs", () => {
    const { signals, likedIds } = tasteSignalsFromRows(
      [
        { job_id: 1, signal_type: "like", job_title: "Solutions Engineer", employer_name: "Legora", created_at: daysAgo(1), jobs: null },
        { job_id: 2, signal_type: "hide", job_title: null, employer_name: "Saab", created_at: daysAgo(2), jobs: { headline: "Systemtestare" } },
        { job_id: null, signal_type: "like", job_title: "AI Engineer", employer_name: null, created_at: daysAgo(3), jobs: null },
        { job_id: 4, signal_type: "apply", job_title: "Ignored", employer_name: null, created_at: daysAgo(3), jobs: null },
      ],
      [{ job_title: "Junior Developer", company: "Spaza", applied_at: daysAgo(4), created_at: daysAgo(5) }],
    );
    expect(signals).toEqual([
      { kind: "like", title: "Solutions Engineer", employer: "Legora", at: daysAgo(1) },
      { kind: "hide", title: "Systemtestare", employer: "Saab", at: daysAgo(2) },
      { kind: "like", title: "AI Engineer", employer: null, at: daysAgo(3) },
      { kind: "apply", title: "Junior Developer", employer: "Spaza", at: daysAgo(4) },
    ]);
    expect([...likedIds]).toEqual([1]);
  });

  it("reads the embedded job whether it comes as an object or a list", () => {
    const { signals } = tasteSignalsFromRows([{ job_id: 2, signal_type: "hide", job_title: null, employer_name: null, created_at: daysAgo(1), jobs: [{ headline: "QA Engineer" }] }], []);
    expect(signals[0].title).toBe("QA Engineer");
  });
});

describe("tasteSignalsFromRows with repeated likes", () => {
  it("counts a role liked twice (a fast double click) once", () => {
    const like = { job_id: 1, signal_type: "like", job_title: "Solutions Engineer", employer_name: "Legora", jobs: null };
    const { signals } = tasteSignalsFromRows([{ ...like, created_at: daysAgo(1) }, { ...like, created_at: daysAgo(1) }], []);
    expect(signals).toHaveLength(1);
  });
});
