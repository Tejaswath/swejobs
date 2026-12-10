import { describe, expect, it } from "vitest";

import {
  buildReachMessages,
  extractEmailsFromText,
  followUpDate,
  linkedinSearches,
  parseJobtechContacts,
} from "./reachHuman";

describe("parseJobtechContacts", () => {
  it("keeps named contacts with their role, email and phone", () => {
    const ad = {
      application_contacts: [
        { name: "Anna Svensson", description: "Rekryterare", email: "anna.svensson@acme.se", telephone: "070-123 45 67" },
        { name: null, description: "Facklig", email: null, telephone: null },
      ],
    };
    expect(parseJobtechContacts(ad)).toEqual([
      { name: "Anna Svensson", title: "Rekryterare", email: "anna.svensson@acme.se", phone: "070-123 45 67", source: "ad" },
    ]);
  });

  it("returns nothing for a missing or malformed ad", () => {
    expect(parseJobtechContacts(null)).toEqual([]);
    expect(parseJobtechContacts({ application_contacts: "x" })).toEqual([]);
  });

  it("keeps an email-only contact, named after the address", () => {
    expect(parseJobtechContacts({ application_contacts: [{ email: "jobs@acme.se" }] })).toEqual([
      { name: "jobs@acme.se", title: null, email: "jobs@acme.se", phone: null, source: "ad" },
    ]);
  });
});

describe("extractEmailsFromText", () => {
  it("finds addresses in the ad text, lower-cased and unique", () => {
    const text = "Frågor? Kontakta Anna.Svensson@Acme.se eller anna.svensson@acme.se. Ansök via noreply@teamtailor.com";
    expect(extractEmailsFromText(text)).toEqual(["anna.svensson@acme.se"]);
  });

  it("ignores image file names that look like addresses", () => {
    expect(extractEmailsFromText("logo@2x.png and hr@firm.se.")).toEqual(["hr@firm.se"]);
  });
});

describe("linkedinSearches", () => {
  it("builds LinkedIn people searches for recruiters, managers and engineers at the company", () => {
    const searches = linkedinSearches("Acme AB");
    expect(searches.map((search) => search.label)).toEqual(["Recruiters", "Engineering managers", "Engineers"]);
    expect(searches[0].url).toBe(
      "https://www.linkedin.com/search/results/people/?keywords=Acme%20recruiter%20OR%20talent%20acquisition",
    );
  });

  it("drops the legal suffix from the company name", () => {
    expect(linkedinSearches("Knowit Aktiebolag (publ)")[2].url).toContain("keywords=Knowit%20software%20engineer");
  });
});

describe("buildReachMessages", () => {
  const base = {
    firstName: "Anna",
    role: "Junior Backend Developer",
    company: "Acme",
    ownerName: "Tejas Barla",
    pitch: "Software engineer, Python and React",
  };

  it("keeps the LinkedIn connection note within 300 characters", () => {
    const long = { ...base, role: "R".repeat(200), pitch: "P".repeat(200) };
    expect(buildReachMessages(long).connectNote.length).toBeLessThanOrEqual(300);
  });

  it("greets the person by first name and names the role", () => {
    const messages = buildReachMessages(base);
    expect(messages.connectNote.startsWith("Hi Anna,")).toBe(true);
    expect(messages.connectNote).toContain("Junior Backend Developer");
    expect(messages.emailSubject).toBe("Application: Junior Backend Developer – Tejas Barla");
    expect(messages.emailBody).toContain("I've attached my CV");
  });

  it("puts the job reference in the email subject", () => {
    expect(buildReachMessages({ ...base, reference: "Platsbanken ad 31808164" }).emailSubject).toBe(
      "Application: Junior Backend Developer (Platsbanken ad 31808164) – Tejas Barla",
    );
  });

  it("falls back to a neutral greeting without a name", () => {
    expect(buildReachMessages({ ...base, firstName: "" }).linkedinMessage.startsWith("Hi,")).toBe(true);
  });
});

describe("followUpDate", () => {
  it("skips the weekend: Friday + 5 working days is the next Friday", () => {
    expect(followUpDate(new Date("2026-12-11T10:00:00"))).toBe("2026-12-18");
  });

  it("Monday + 5 working days is the next Monday", () => {
    expect(followUpDate(new Date("2026-12-14T10:00:00"))).toBe("2026-12-21");
  });
});
