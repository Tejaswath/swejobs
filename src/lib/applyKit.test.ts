import { describe, expect, it } from "vitest";

import { applicationEmail, assistantPrompt, CURRENT_SCRIPT_VERSION, scriptCanAttach } from "./applyKit";

describe("assistantPrompt", () => {
  it("names the job by id, title and company, and nothing personal", () => {
    expect(assistantPrompt({ id: 31808164, title: "Junior mjukvaruutvecklare till SPAZA", company: "Runius Design AB" })).toBe(
      "Prepare my application for SweJobs job 31808164: Junior mjukvaruutvecklare till SPAZA at Runius Design AB.",
    );
    expect(assistantPrompt({ id: 7, title: "  Data Engineer ", company: "" })).toBe("Prepare my application for SweJobs job 7: Data Engineer.");
  });
});

describe("applicationEmail", () => {
  it("quotes the reference in the subject and keeps the note short", () => {
    const email = applicationEmail({ title: "Junior developer", reference: "Platsbanken ad 31808164", ownerName: "Tejaswath Barla", pitch: "" });
    expect(email.subject).toBe("Application: Junior developer (Platsbanken ad 31808164) – Tejaswath Barla");
    expect(email.body).toBe(
      [
        "Hello,",
        "",
        "I'm applying for the Junior developer role (Platsbanken ad 31808164). My CV is attached.",
        "",
        "I'd be glad to tell you more about my experience in an interview.",
        "",
        "Best regards,",
      ].join("\n"),
    );
  });

  it("adds your pitch, and leaves out what it doesn't know", () => {
    const email = applicationEmail({ title: "Data Engineer", reference: null, ownerName: "", pitch: "I build data pipelines in Python." });
    expect(email.subject).toBe("Application: Data Engineer");
    expect(email.body).toContain("My CV is attached.\n\nI build data pipelines in Python.\n\nI'd be glad");
  });

  it("doesn't double the full stop after a pitch", () => {
    expect(applicationEmail({ title: "X", reference: null, ownerName: "", pitch: "I like APIs" }).body).toContain("\n\nI like APIs.\n\n");
  });
});

describe("scriptCanAttach", () => {
  it("knows which Gmail scripts attach CVs", () => {
    expect(scriptCanAttach(CURRENT_SCRIPT_VERSION)).toBe(true);
    expect(scriptCanAttach("2099-01-01")).toBe(true);
    expect(scriptCanAttach(null)).toBe(false);
    expect(scriptCanAttach(undefined)).toBe(false);
  });
});
