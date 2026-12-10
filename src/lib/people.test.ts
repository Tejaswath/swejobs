import { describe, expect, it } from "vitest";

import { contactState, countByContactState, sameCompany } from "./people";
import { parseLinkedInProfile, PEOPLE_FILTERS_FROM } from "./people";

const touch = (overrides: Partial<{ replied_at: string | null; follow_up_on: string | null }> = {}) => ({
  replied_at: null,
  follow_up_on: null,
  ...overrides,
});

describe("contactState", () => {
  it("is new when nobody has been contacted", () => {
    expect(contactState(null, "2026-12-08")).toBe("new");
  });

  it("is replied once a reply is logged, even if a follow-up date passed", () => {
    expect(contactState(touch({ replied_at: "2026-12-04T10:00:00Z", follow_up_on: "2026-12-01" }), "2026-12-08")).toBe("replied");
  });

  it("is due on or after the follow-up date", () => {
    expect(contactState(touch({ follow_up_on: "2026-12-08" }), "2026-12-08")).toBe("due");
    expect(contactState(touch({ follow_up_on: "2026-12-01" }), "2026-12-08")).toBe("due");
  });

  it("is waiting before the follow-up date or when none is set", () => {
    expect(contactState(touch({ follow_up_on: "2026-12-09" }), "2026-12-08")).toBe("waiting");
    expect(contactState(touch(), "2026-12-08")).toBe("waiting");
  });
});

describe("countByContactState", () => {
  it("counts every state, including empty ones", () => {
    expect(countByContactState(["due", "due", "replied"])).toEqual({ all: 3, due: 2, waiting: 0, replied: 1, new: 0 });
  });
});

describe("sameCompany", () => {
  it("matches case-insensitively and on containment", () => {
    expect(sameCompany("Klarna Bank AB", "klarna")).toBe(true);
    expect(sameCompany("Spotify", "King")).toBe(false);
    expect(sameCompany(null, "King")).toBe(false);
  });
});

describe("parseLinkedInProfile", () => {
  it("reads a profile link, with or without https, www or a country prefix", () => {
    expect(parseLinkedInProfile("https://www.linkedin.com/in/anna-svensson-1a2b3c/")).toEqual({
      url: "https://www.linkedin.com/in/anna-svensson-1a2b3c",
      name: "Anna Svensson",
    });
    expect(parseLinkedInProfile("se.linkedin.com/in/erik-lind?utm_source=share")).toEqual({ url: "https://www.linkedin.com/in/erik-lind", name: "Erik Lind" });
    expect(parseLinkedInProfile("  linkedin.com/in/johan  ")).toEqual({ url: "https://www.linkedin.com/in/johan", name: "Johan" });
  });

  it("decodes names with Nordic letters", () => {
    expect(parseLinkedInProfile("https://linkedin.com/in/bj%C3%B6rn-%C3%A5berg-77")?.name).toBe("Björn Åberg");
  });

  it("takes a profile whose link has no name in it, with a placeholder to rename", () => {
    expect(parseLinkedInProfile("linkedin.com/in/a1b2c3")).toEqual({ url: "https://www.linkedin.com/in/a1b2c3", name: "LinkedIn contact" });
  });

  it("rejects anything that isn't a person's profile", () => {
    expect(parseLinkedInProfile("https://www.linkedin.com/company/spotify")).toBeNull();
    expect(parseLinkedInProfile("https://example.com/in/anna")).toBeNull();
    expect(parseLinkedInProfile("https://notlinkedin.com/in/anna")).toBeNull();
    expect(parseLinkedInProfile("anna svensson")).toBeNull();
    expect(parseLinkedInProfile("")).toBeNull();
  });
});

describe("PEOPLE_FILTERS_FROM", () => {
  it("is five: filters only help once there are a few people", () => {
    expect(PEOPLE_FILTERS_FROM).toBe(5);
  });
});
