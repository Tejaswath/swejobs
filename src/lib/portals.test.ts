import { describe, expect, it } from "vitest";

import { ATS_SEARCHES, atsGoogleSearchUrl, PORTAL_GROUPS } from "./portals";

describe("portals", () => {
  it("lists the Nordics first, in the owner's priority order", () => {
    expect(PORTAL_GROUPS.slice(0, 4).map((group) => group.key)).toEqual(["se", "dk", "no", "fi"]);
  });

  it("uses https links only, with no duplicate within a group", () => {
    for (const group of PORTAL_GROUPS) {
      const urls = group.portals.map((portal) => portal.url);
      expect(new Set(urls).size).toBe(urls.length);
      for (const url of urls) expect(url.startsWith("https://")).toBe(true);
    }
  });

  it("includes Glassdoor and the dev boards the owner asked for", () => {
    const names = PORTAL_GROUPS.flatMap((group) => group.portals.map((portal) => portal.name));
    for (const name of ["Glassdoor", "arc.dev", "Built In", "Welcome to the Jungle"]) expect(names).toContain(name);
  });

  it("leaves out dead sites and local-language public-sector portals", () => {
    const urls = PORTAL_GROUPS.flatMap((group) => group.portals.map((portal) => portal.url)).join(" ");
    for (const host of ["honeypot.io", "workinnorway.no", "kuntarekry.fi", "interamt.de", "emploipublic.fr"]) {
      expect(urls).not.toContain(host);
    }
  });

  it("never puts personal data in search links", () => {
    const urls = PORTAL_GROUPS.flatMap((group) => group.portals.map((portal) => portal.url));
    for (const url of [...urls, ...ATS_SEARCHES.map((search) => search.url)]) {
      expect(url).not.toMatch(/@|email|name=|phone/i);
    }
  });
});

describe("atsGoogleSearchUrl", () => {
  it("searches the ATS sites for junior building roles in the past week", () => {
    const url = new URL(atsGoogleSearchUrl(["Sweden", "Stockholm"]));
    const query = url.searchParams.get("q") ?? "";
    expect(url.hostname).toBe("www.google.com");
    expect(url.searchParams.get("tbs")).toBe("qdr:w");
    expect(query).toContain("site:jobs.ashbyhq.com");
    expect(query).toContain("site:teamtailor.com");
    expect(query).toContain('"forward deployed"');
    expect(query).toContain("junior");
    expect(query).toContain("(Sweden OR Stockholm)");
  });

  it("offers one search per Nordic country plus remote Europe", () => {
    expect(ATS_SEARCHES.map((search) => search.label)).toEqual(["Sweden", "Denmark", "Norway", "Finland", "Remote Europe"]);
  });
});
