import { describe, expect, it } from "vitest";

import { companyLogoDomain, companyLogoUrl } from "@/lib/companyLogo";

describe("companyLogoDomain", () => {
  it("knows the domains of employers in the feed, however the name is written", () => {
    expect(companyLogoDomain({ name: "Spotify" })).toBe("spotify.com");
    expect(companyLogoDomain({ name: "lovable" })).toBe("lovable.dev");
    expect(companyLogoDomain({ name: "AFRY" })).toBe("afry.com");
    expect(companyLogoDomain({ name: "Axis Communications Aktiebolag" })).toBe("axis.com");
    expect(companyLogoDomain({ name: "ARM Sweden AB" })).toBe("arm.com");
    expect(companyLogoDomain({ name: "H&M Group" })).toBe("hm.com");
  });

  it("falls back to the company's own careers site from the ad link", () => {
    expect(companyLogoDomain({ name: "Logikfabriken AB", sourceUrl: "https://jobs.logikfabriken.se/jobs/123" })).toBe("logikfabriken.se");
    expect(companyLogoDomain({ name: "Soros Consulting AB", sourceUrl: "https://sorosconsulting.se/jobb/1" })).toBe("sorosconsulting.se");
    expect(companyLogoDomain({ name: "Example Ltd", sourceUrl: "https://careers.example.co.uk/role" })).toBe("example.co.uk");
  });

  it("only trusts the ad's host when it looks like the company's own site", () => {
    expect(companyLogoDomain({ name: "Small Scale Labs AB", sourceUrl: "https://docs.google.com/forms/d/e/abc/viewform" })).toBeNull();
    expect(companyLogoDomain({ name: "Acme AB", sourceUrl: "https://form.typeform.com/to/xyz" })).toBeNull();
    expect(companyLogoDomain({ name: "Meta Bytes AB", sourceUrl: "https://kneg.metabytes.se/jobs/1" })).toBe("metabytes.se");
    expect(companyLogoDomain({ name: "Senna AB", sourceUrl: "https://sennagroup.se/jobb" })).toBe("sennagroup.se");
    expect(companyLogoDomain({ name: "Sigma Industry South AB", sourceUrl: "https://sigma.se/jobb/1" })).toBe("sigma.se");
    expect(companyLogoDomain({ name: "Done Sweden AB", sourceUrl: "https://careers.done.green/jobs/1" })).toBe("done.green");
    expect(companyLogoDomain({ name: "Quattro Bemanning & Rekrytering AB", sourceUrl: "https://careers.qbemanning.se/jobs/1" })).toBe("qbemanning.se");
    // A site whose name only sits inside the company's: another firm's.
    expect(companyLogoDomain({ name: "Radeptus i Sverige AB", sourceUrl: "https://rekrytering.adeptus.se/jobs/1" })).toBeNull();
  });

  it("never uses a job board or ATS host as the company's logo", () => {
    for (const sourceUrl of [
      "https://jobs.ashbyhq.com/acme/1",
      "https://boards.greenhouse.io/acme/jobs/1",
      "https://job-boards.eu.greenhouse.io/acme/jobs/1",
      "https://jobs.lever.co/acme/1",
      "https://acme.teamtailor.com/jobs/1",
      "https://jobs.smartrecruiters.com/acme/1",
      "https://acme.wd3.myworkdayjobs.com/x",
      "https://arbetsformedlingen.se/platsbanken/annonser/1",
      "https://www.arbeitnow.nl/jobs/1",
      "https://thehub.io/jobs/1",
      "https://acme-ab.contactrh.com/jobs/1",
    ]) {
      expect(companyLogoDomain({ name: "Unknown Co", sourceUrl })).toBeNull();
    }
  });

  it("returns null when there's nothing to go on", () => {
    expect(companyLogoDomain({ name: "" })).toBeNull();
    expect(companyLogoDomain({ name: "Unknown Co", sourceUrl: "not a url" })).toBeNull();
    expect(companyLogoDomain({ name: "Unknown Co", sourceUrl: null })).toBeNull();
  });
});

describe("companyLogoUrl", () => {
  it("asks for a 64px icon for the domain", () => {
    expect(companyLogoUrl("spotify.com")).toBe("https://www.google.com/s2/favicons?domain=spotify.com&sz=64");
  });
});
