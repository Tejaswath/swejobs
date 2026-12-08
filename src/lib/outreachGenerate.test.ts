import { describe, expect, it } from "vitest";

import { capRemaining, pickRowsToDraft, statusPatch, type GenerateRow } from "./outreachGenerate";

const today = new Date("2026-12-10T12:00:00");
const row = (overrides: Partial<GenerateRow>): GenerateRow => ({
  id: "x",
  email: "a@x.io",
  email_confidence: "high",
  score: 5,
  status: "queued",
  drafted_at: null,
  gmail_draft_id: null,
  gmail_thread_id: null,
  sent_at: null,
  replied_at: null,
  ...overrides,
});

describe("capRemaining", () => {
  it("counts drafts made today against the cap", () => {
    const rows = Array.from({ length: 25 }, (_, i) => row({ id: `r${i}`, status: "drafted", drafted_at: "2026-12-10T08:00:00" }));
    expect(capRemaining(rows, 25, today)).toBe(0);
    expect(capRemaining([...rows.slice(0, 5), row({ drafted_at: "2026-12-09T08:00:00" })], 25, today)).toBe(20);
  });
});

describe("pickRowsToDraft", () => {
  it("takes the best queued rows with a usable, not-yet-contacted email, within the cap", () => {
    const rows = [
      row({ id: "low", email_confidence: "low", score: 10 }),
      row({ id: "noemail", email: "", score: 9 }),
      row({ id: "dupe", email: "Sent@x.io", score: 8 }),
      row({ id: "sent", email: "sent@x.io", status: "sent" }),
      row({ id: "a", email: "a@x.io", score: 7 }),
      row({ id: "b", email: "b@x.io", score: 6, email_confidence: "medium" }),
      row({ id: "c", email: "c@x.io", score: 4 }),
      row({ id: "a2", email: "A@x.io", score: 3 }),
    ];
    expect(pickRowsToDraft(rows, 20, 25).map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(pickRowsToDraft(rows, 20, 2).map((r) => r.id)).toEqual(["a", "b"]);
    expect(pickRowsToDraft(rows, 1, 25).map((r) => r.id)).toEqual(["a"]);
    expect(pickRowsToDraft(rows, 20, 0)).toEqual([]);
  });
});

describe("statusPatch", () => {
  const drafted = row({ status: "drafted", gmail_draft_id: "r1", gmail_thread_id: "t1" });

  it("marks a sent draft and sets a follow-up three working days later", () => {
    // Thursday 10 Dec 2026 → Tuesday 15 Dec.
    expect(statusPatch(drafted, { key: "x", draftExists: false, sentAt: "2026-12-10T09:00:00.000Z", repliedAt: null })).toEqual({
      status: "sent",
      sent_at: "2026-12-10T09:00:00.000Z",
      follow_up_on: "2026-12-15",
    });
  });

  it("marks a reply", () => {
    const sent = row({ status: "sent", sent_at: "2026-12-10T09:00:00.000Z", gmail_thread_id: "t1" });
    expect(statusPatch(sent, { key: "x", draftExists: false, sentAt: "2026-12-10T09:00:00.000Z", repliedAt: "2026-12-11T10:00:00.000Z" })).toEqual({
      status: "replied",
      replied_at: "2026-12-11T10:00:00.000Z",
    });
  });

  it("does nothing while the draft is still in Gmail or nothing changed", () => {
    expect(statusPatch(drafted, { key: "x", draftExists: true, sentAt: null, repliedAt: null })).toBeNull();
    const sent = row({ status: "sent", sent_at: "2026-12-10T09:00:00.000Z" });
    expect(statusPatch(sent, { key: "x", draftExists: false, sentAt: "2026-12-10T09:00:00.000Z", repliedAt: null })).toBeNull();
  });

  it("puts a deleted, unsent draft back in the queue", () => {
    expect(statusPatch(drafted, { key: "x", draftExists: false, sentAt: null, repliedAt: null })).toEqual({
      status: "queued",
      gmail_draft_id: null,
      gmail_message_id: null,
      gmail_thread_id: null,
      drafted_at: null,
    });
  });
});
