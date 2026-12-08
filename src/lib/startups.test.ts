import { describe, expect, it } from "vitest";

import { locationFit, scoreStartup, shortBatch, type Startup } from "./startups";

const base: Startup = {
  id: "1",
  slug: "acme",
  name: "Acme",
  website: "https://acme.dev",
  domain: "acme.dev",
  one_liner: "Developer tools for API testing",
  batch: "Winter 2026",
  batch_date: "2026-01-01",
  team_size: 1,
  locations: "Remote",
  regions: ["Remote"],
  tags: ["AI", "B2B", "Developer Tools"],
  industry: "B2B",
  is_hiring: true,
  logo_url: null,
  founders: null,
  jobs: null,
};

const today = new Date("2026-12-10T12:00:00Z");

describe("locationFit", () => {
  it("rewards Europe, Sweden and remote, and pushes US-only on-site down", () => {
    expect(locationFit(["Europe"], "")).toBe(1);
    expect(locationFit(["Fully Remote"], "")).toBe(1);
    expect(locationFit([], "Stockholm, Sweden")).toBe(1);
    expect(locationFit(["United States of America", "America / Canada"], "San Francisco, CA, USA")).toBe(-2);
    expect(locationFit([], "")).toBe(0);
  });
});

describe("scoreStartup", () => {
  it("scores a recent, tiny, remote dev-tools startup high", () => {
    expect(scoreStartup(base, ["typescript"], today)).toBeGreaterThanOrEqual(8);
  });

  it("scores an old, large, US-only on-site company low", () => {
    const old: Startup = {
      ...base,
      one_liner: "Consumer marketplace",
      tags: ["Marketplace"],
      batch: "Winter 2012",
      batch_date: "2012-01-01",
      team_size: 500,
      regions: ["United States of America", "America / Canada"],
      locations: "San Francisco, CA, USA",
    };
    expect(scoreStartup(old, [], today)).toBeLessThanOrEqual(2);
  });

  it("stays between 0 and 10 and is a whole number", () => {
    const skills = ["ai", "b2b", "api", "typescript", "python", "react", "developer tools"];
    const high = scoreStartup({ ...base, regions: ["Europe", "Remote"] }, skills, today);
    expect(high).toBeLessThanOrEqual(10);
    expect(Number.isInteger(high)).toBe(true);
    const low = scoreStartup({ ...base, tags: [], one_liner: "", batch_date: null, team_size: null, regions: ["United States of America"], locations: "NYC" }, [], today);
    expect(low).toBeGreaterThanOrEqual(0);
  });

  it("counts the owner's skills found in tags or the one-liner", () => {
    const plain: Startup = { ...base, tags: ["Fintech"], one_liner: "Payments with Rust" };
    expect(scoreStartup(plain, ["rust"], today)).toBeGreaterThan(scoreStartup(plain, [], today));
  });
});

describe("shortBatch", () => {
  it("turns YC batch names into compact labels", () => {
    expect(shortBatch("Winter 2026")).toBe("W26");
    expect(shortBatch("Summer 2025")).toBe("S25");
    expect(shortBatch("Fall 2024")).toBe("F24");
    expect(shortBatch("Spring 2025")).toBe("X25");
    expect(shortBatch("IK12")).toBe("IK12");
    expect(shortBatch("")).toBe("");
  });
});
