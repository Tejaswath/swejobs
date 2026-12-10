import { describe, expect, it } from "vitest";

import {
  companySiteFromUrl,
  fetchFreshRoles,
  isNearby,
  mergeFreshRoles,
  parseHnJobTitle,
  parseWhoIsHiringComment,
  type FreshRole,
} from "./freshRoles";

describe("parseHnJobTitle", () => {
  it("reads company, YC batch, role and location", () => {
    expect(parseHnJobTitle("Zeit AI (YC S24) is hiring a product engineer (London)")).toEqual({
      company: "Zeit AI",
      batch: "S24",
      role: "Product engineer",
      location: "London",
    });
  });

  it("handles 'Is Hiring' without a location", () => {
    expect(parseHnJobTitle("QuestDB (YC S20) Is Hiring a Core Database Engineer")).toEqual({
      company: "QuestDB",
      batch: "S20",
      role: "Core Database Engineer",
      location: null,
    });
  });

  it("handles titles without a YC batch", () => {
    expect(parseHnJobTitle("Flexport Is Hiring a Biz Ops Leader in Office of CEO")).toMatchObject({ company: "Flexport", batch: null, role: "Biz Ops Leader in Office of CEO" });
  });

  it("falls back to the whole title", () => {
    expect(parseHnJobTitle("Join us at Acme")).toEqual({ company: "Join us at Acme", batch: null, role: "", location: null });
  });
});

describe("parseWhoIsHiringComment", () => {
  const html =
    "Better Stack | <a href=\"https:&#x2F;&#x2F;betterstack.com&#x2F;\" rel=\"nofollow\">https:&#x2F;&#x2F;betterstack.com&#x2F;</a> | Full-stack Engineer | Remote (North America &amp; Europe)<p>We are builders. Write to jobs@betterstack.com</p>";

  it("reads the pipe-separated first line, link and email", () => {
    expect(parseWhoIsHiringComment(html)).toEqual({
      company: "Better Stack",
      batch: null,
      role: "Full-stack Engineer",
      location: "Remote (North America & Europe)",
      url: "https://betterstack.com/",
      email: "jobs@betterstack.com",
    });
  });

  it("finds Swedish cities as the location", () => {
    expect(parseWhoIsHiringComment("Lovable | Software Engineer | Stockholm, Sweden | ONSITE<p>Apply at lovable.dev</p>")).toMatchObject({
      company: "Lovable",
      role: "Software Engineer",
      location: "Stockholm, Sweden",
    });
  });

  it("cleans links and YC batches out of the company and skips job-type columns", () => {
    expect(parseWhoIsHiringComment("Topcalls ( https://www.topcalls.ai ) | Full-time | AI Engineer | REMOTE<p></p>")).toMatchObject({
      company: "Topcalls",
      role: "AI Engineer",
      location: "REMOTE",
    });
    expect(parseWhoIsHiringComment("Enveritas (YC S18, non-profit) | Backend Software Engineer | Remote (Global)")).toMatchObject({
      company: "Enveritas",
      batch: "S18",
    });
  });

  it("never takes the job type or salary for the role", () => {
    expect(parseWhoIsHiringComment("Matcha | REMOTE (Europe) | Full-time")).toMatchObject({ role: "", location: "REMOTE (Europe)" });
    expect(parseWhoIsHiringComment("REX | 90k € to 105k € | REMOTE (Germany)")).toMatchObject({ role: "" });
  });

  it("reads countries as places", () => {
    expect(parseWhoIsHiringComment("REX | Frankfurt, Germany | Platform Engineer | REMOTE (Germany)")).toMatchObject({ role: "Platform Engineer" });
  });

  it("skips comments that don't follow the company | role | place format", () => {
    expect(parseWhoIsHiringComment("We are hiring engineers, ping me")).toBeNull();
  });
});

describe("isNearby", () => {
  it("accepts Sweden, the Nordics, Europe and unrestricted remote", () => {
    for (const place of ["Stockholm, Sweden", "Malmö", "Nordics", "Remote (EU)", "Europe", "REMOTE", "Remote, worldwide"]) {
      expect(isNearby(place)).toBe(true);
    }
  });

  it("rejects on-site elsewhere and remote limited to other regions", () => {
    for (const place of ["NYC", "San Francisco", "Remote (US only)", "REMOTE (Canada, US, UK, Australia, New Zealand)", null]) {
      expect(isNearby(place)).toBe(false);
    }
  });
});

describe("companySiteFromUrl", () => {
  it("keeps the company's own site but not job boards", () => {
    expect(companySiteFromUrl("https://questdb.com/careers/core/")).toBe("https://questdb.com");
    expect(companySiteFromUrl("https://jobs.ashbyhq.com/zeit-ai/92c6")).toBe("");
    expect(companySiteFromUrl("https://www.ycombinator.com/companies/x/jobs/1")).toBe("");
    expect(companySiteFromUrl(null)).toBe("");
  });
});

const role = (overrides: Partial<FreshRole>): FreshRole => ({
  id: "hn-1",
  source: "hn",
  company: "Acme",
  role: "Engineer",
  batch: null,
  location: "Remote",
  url: null,
  email: null,
  postedAt: Date.parse("2026-12-08T10:00:00Z"),
  discussUrl: "https://news.ycombinator.com/item?id=1",
  ...overrides,
});

describe("mergeFreshRoles", () => {
  const now = Date.parse("2026-12-08T12:00:00Z");

  it("puts the newest first, drops month-old posts and duplicates", () => {
    const merged = mergeFreshRoles(
      [
        role({ id: "a", company: "Old", postedAt: now - 40 * 86_400_000 }),
        role({ id: "b", company: "Acme", postedAt: now - 3_600_000 }),
        role({ id: "c", company: "Beta", postedAt: now - 60_000 }),
        role({ id: "d", company: "acme", role: "engineer", postedAt: now - 7_200_000 }),
      ],
      { now },
    );
    expect(merged.map((item) => item.id)).toEqual(["c", "b"]);
  });

  it("leaves out senior-only posts and ones asking for 5+ years, but keeps junior-or-senior posts", () => {
    const merged = mergeFreshRoles(
      [
        role({ id: "a", company: "A", role: "Async-first Python / Data Engineer (10+ yrs)." }),
        role({ id: "b", company: "B", role: "Two roles: Senior Mobile Engineer + Senior Backend Engineer" }),
        role({ id: "c", company: "C", role: "Staff Engineer" }),
        role({ id: "d", company: "D", role: "Full Stack Engineer" }),
        role({ id: "e", company: "E", role: "Junior or Senior Backend Engineer" }),
        role({ id: "f", company: "F", role: "Engineering Lead, 5+ years" }),
        role({ id: "g", company: "G", role: "Founding Engineer (2+ years)" }),
      ],
      { now },
    );
    expect(merged.map((item) => item.id).sort()).toEqual(["d", "e", "g"]);
  });

  it("leaves out companies already in your outreach", () => {
    const merged = mergeFreshRoles([role({ id: "a", company: "Acme" }), role({ id: "b", company: "Beta" })], { now, exclude: new Set(["acme"]) });
    expect(merged.map((item) => item.id)).toEqual(["b"]);
  });
});

describe("fetchFreshRoles", () => {
  const now = Date.parse("2026-12-08T12:00:00Z");
  const seconds = (ms: number) => Math.floor(ms / 1000);

  function fakeFetch(routes: Record<string, unknown>): typeof fetch {
    return (async (input: RequestInfo | URL) => {
      const url = String(input);
      const key = Object.keys(routes).find((prefix) => url.includes(prefix));
      if (!key) return new Response("not found", { status: 404 });
      return new Response(JSON.stringify(routes[key]), { status: 200 });
    }) as typeof fetch;
  }

  it("combines HN job posts and this month's Who is hiring thread", async () => {
    const roles = await fetchFreshRoles(
      fakeFetch({
        "tags=job": {
          hits: [{ objectID: "11", title: "Zeit AI (YC S24) is hiring a product engineer (London)", url: "https://jobs.ashbyhq.com/zeit", created_at_i: seconds(now - 3_600_000) }],
        },
        "author_whoishiring": { hits: [{ objectID: "500", title: "Ask HN: Who is hiring? (December 2026)" }] },
        "story_500": {
          hits: [
            { objectID: "21", parent_id: 500, comment_text: "Lovable | Software Engineer | Stockholm, Sweden<p>hi</p>", created_at_i: seconds(now - 60_000) },
            { objectID: "22", parent_id: 21, comment_text: "a reply | not | a post", created_at_i: seconds(now) },
          ],
        },
      }),
      now,
    );
    expect(roles.map((item) => [item.company, item.source])).toEqual([
      ["Lovable", "whoishiring"],
      ["Zeit AI", "hn"],
    ]);
    expect(roles[0].discussUrl).toBe("https://news.ycombinator.com/item?id=21");
  });

  it("still returns what it could load when one source fails", async () => {
    const roles = await fetchFreshRoles(
      fakeFetch({ "tags=job": { hits: [{ objectID: "11", title: "Acme (YC W25) is hiring engineers", url: null, created_at_i: seconds(now) }] } }),
      now,
    );
    expect(roles.map((item) => item.company)).toEqual(["Acme"]);
  });
});

describe("mergeFreshRoles and junk", () => {
  const now = Date.parse("2026-12-08T12:00:00Z");

  it("drops posts whose role is a web address, sales or commission-only, and keeps building roles", () => {
    const merged = mergeFreshRoles(
      [
        role({ id: "url", company: "Lucia", source: "whoishiring", role: "luciaprotocol.com", postedAt: now - 1000 }),
        role({ id: "closer", company: "Growth Co", source: "whoishiring", role: "Commission-only Closer / Setter", postedAt: now - 2000 }),
        role({ id: "ae", company: "SalesCo", source: "whoishiring", role: "Account Executive", postedAt: now - 3000 }),
        role({ id: "sdr", company: "Pipe", source: "hn", role: "Sales Development Representative", postedAt: now - 4000 }),
        role({ id: "ops", company: "Ops Inc", source: "whoishiring", role: "Office Manager", postedAt: now - 5000 }),
        role({ id: "eng", company: "Zeit AI", source: "whoishiring", role: "Founding Engineer", postedAt: now - 6000 }),
        role({ id: "sol", company: "Legal AI", source: "whoishiring", role: "Solutions Engineer", postedAt: now - 7000 }),
        role({ id: "open", company: "Quiet Co", source: "hn", role: "", postedAt: now - 8000 }),
      ],
      { now },
    );
    expect(merged.map((item) => item.id)).toEqual(["eng", "sol", "open"]);
  });
});
