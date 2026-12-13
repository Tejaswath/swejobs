import { describe, expect, it } from "vitest";
import { applyLink, isGenericApplyUrl } from "@/lib/applyLink";

describe("isGenericApplyUrl", () => {
  it("flags careers homepages that don't point at one posting", () => {
    for (const url of [
      "https://careers.arm.com/emerging-talent",
      "https://www.kambi.com/careers/",
      "https://jobs.sinix.se/",
      "https://www.deel.com/",
      "https://selectarecruitment.se/lediga-uppdrag",
      "https://app.faverli.com/onboarding",
    ]) {
      expect(isGenericApplyUrl(url), url).toBe(true);
    }
  });

  it("keeps links to a specific posting", () => {
    for (const url of [
      "https://careers.arm.com/job/lund/graduate-gpu-hardware-verification-engineer/33099/104249342384",
      "https://jobs.ashbyhq.com/legora/4f1c2a0e-1111-2222-3333-444455556666",
      "https://boards.greenhouse.io/spotify/jobs/1234567",
      "https://www.aplitrak.com/?adid=eWx2YS5zdGFnbGVy",
      "https://spotify.com/jobs/1",
      "https://fortnoxab.teamtailor.com/jobs/5512345-backend-developer",
    ]) {
      expect(isGenericApplyUrl(url), url).toBe(false);
    }
  });
});

describe("applyLink", () => {
  it("searches the company's own site for the exact title when the ad only links a careers page", () => {
    const link = applyLink({
      id: 31818960,
      headline: "Graduate GPU Hardware Verification Engineer",
      source_url: "https://careers.arm.com/emerging-talent",
    });
    expect(link?.generic).toBe(true);
    const url = new URL(link!.href);
    expect(url.hostname).toBe("www.google.com");
    expect(url.searchParams.get("q")).toBe('"Graduate GPU Hardware Verification Engineer" site:careers.arm.com');
  });

  it("links straight to the posting when it has one", () => {
    expect(applyLink({ id: 1, headline: "Backend Engineer", source_url: "https://spotify.com/jobs/1" })).toEqual({
      href: "https://spotify.com/jobs/1",
      generic: false,
    });
  });

  it("returns null for a feed link that is not http or https", () => {
    expect(applyLink({ id: 1, headline: "X", source_url: "javascript:fetch(`//x?`+localStorage)//123" })).toBeNull();
    expect(applyLink({ id: 1, headline: "X", source_url: "data:text/html,hi" })).toBeNull();
  });

  it("returns null when there is no link at all", () => {
    expect(applyLink({ id: 1, headline: "X", source_url: null })).toBeNull();
  });
});
