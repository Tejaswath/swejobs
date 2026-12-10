import { describe, expect, it } from "vitest";

import code from "../../extension/apps-script/Code.gs?raw";

import { CURRENT_SCRIPT_VERSION } from "./applyKit";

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

  it("attaches files from the request body, at most 2 of 5 MB each, and reports how many", () => {
    expect(executable).toMatch(/Utilities\.base64Decode\(/);
    expect(executable).toMatch(/slice\(0,\s*2\)/);
    expect(executable).toMatch(/5 \* 1024 \* 1024/);
    expect(executable).toContain("attached: attachments.length");
  });

  it("reports the version the app expects on ping", () => {
    expect(executable).toContain(`var VERSION = "${CURRENT_SCRIPT_VERSION}";`);
    expect(executable).toMatch(/action === "ping"\) return reply_\(\{ ok: true, email: me_\(\), version: VERSION \}\)/);
  });

  it("has a runnable authorizeGmail function that asks for Gmail access", () => {
    expect(executable).toMatch(/function authorizeGmail\(\)\s*\{[^}]*GmailApp\.getDrafts\(/);
  });
});
