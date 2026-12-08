import { describe, expect, it } from "vitest";

import { contactState, countByContactState, sameCompany } from "./people";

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
