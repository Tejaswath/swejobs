import { describe, expect, it } from "vitest";

import { addWorkingDays, fillTemplate, firstName, isMissingTableError, mailtoHref } from "@/lib/outreach";

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

describe("fillTemplate", () => {
  it("fills known variables", () => {
    expect(fillTemplate("Hi {first_name}, the {role} role at {company}", { first_name: "Anna", company: "Spotify", role: "Backend Engineer" })).toBe(
      "Hi Anna, the Backend Engineer role at Spotify",
    );
  });

  it("leaves a placeholder visible when its value is missing", () => {
    expect(fillTemplate("Hi {first_name} at {company}", { company: "Spotify" })).toBe("Hi {first_name} at Spotify");
    expect(fillTemplate("Hi {first_name}", { first_name: "  " })).toBe("Hi {first_name}");
  });

  it("leaves unknown placeholders alone", () => {
    expect(fillTemplate("See {link}", { company: "X" })).toBe("See {link}");
  });
});

describe("addWorkingDays", () => {
  it("skips weekends", () => {
    expect(ymd(addWorkingDays(new Date(2026, 11, 11), 5))).toBe("2026-12-18"); // Fri + 5 -> Fri
    expect(ymd(addWorkingDays(new Date(2026, 11, 9), 3))).toBe("2026-12-14"); // Wed + 3 -> Mon
  });
});

describe("mailtoHref", () => {
  it("encodes subject and body", () => {
    expect(mailtoHref("a@b.se", "Hello there", "Line 1\nLine 2")).toBe("mailto:a@b.se?subject=Hello%20there&body=Line%201%0ALine%202");
  });
});

describe("firstName", () => {
  it("takes the first word", () => {
    expect(firstName("Anna Svensson")).toBe("Anna");
    expect(firstName("  ")).toBe("");
  });
});

describe("isMissingTableError", () => {
  it("recognises a table that has not been created yet", () => {
    expect(isMissingTableError({ code: "PGRST205", message: "Could not find the table" })).toBe(true);
    expect(isMissingTableError({ code: "42P01", message: 'relation "outreach_touches" does not exist' })).toBe(true);
    expect(isMissingTableError({ code: "23505", message: "duplicate" })).toBe(false);
    expect(isMissingTableError(null)).toBe(false);
  });
});
