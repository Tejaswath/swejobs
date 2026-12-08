import { describe, expect, it } from "vitest";

import code from "../../extension/apps-script/Code.gs?raw";

// The owner's rule: SweJobs never sends email. The script may only create drafts and read status.
describe("Apps Script (Code.gs)", () => {
  const executable = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

  it("has no way to send email", () => {
    expect(executable).not.toMatch(/sendEmail|MailApp|\.send\s*\(|GmailApp\.sendEmail|\.reply\s*\(|\.forward\s*\(/);
  });

  it("creates drafts, checks a secret and caps batch size", () => {
    expect(executable).toContain("GmailApp.createDraft(");
    expect(executable).toContain("SWEJOBS_SECRET");
    expect(executable).toMatch(/MAX_DRAFTS\s*=\s*25/);
  });

  it("has a runnable authorizeGmail function that asks for Gmail access", () => {
    expect(executable).toMatch(/function authorizeGmail\(\)\s*\{[^}]*GmailApp\.getDrafts\(/);
  });
});
