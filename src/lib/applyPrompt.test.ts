import { beforeEach, describe, expect, it } from "vitest";

import { markAsked, recordPostingOpen, takeEligiblePrompt, type PendingApply } from "@/lib/applyPrompt";

class MemoryKV {
  private data = new Map<string, string>();
  getItem(key: string) {
    return this.data.has(key) ? (this.data.get(key) as string) : null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

const job = (jobId: number, at: number): PendingApply => ({ jobId, title: `Role ${jobId}`, company: "Acme", url: null, at });

describe("apply prompt", () => {
  let session: MemoryKV;
  let local: MemoryKV;

  beforeEach(() => {
    session = new MemoryKV();
    local = new MemoryKV();
  });

  it("asks once the user has been away at least 15 seconds", () => {
    recordPostingOpen(session, job(1, 1_000));
    expect(takeEligiblePrompt(session, local, 11_000)).toBeNull();
    expect(takeEligiblePrompt(session, local, 17_000)?.jobId).toBe(1);
  });

  it("clears the pending entry once it has been taken", () => {
    recordPostingOpen(session, job(1, 0));
    takeEligiblePrompt(session, local, 20_000);
    expect(takeEligiblePrompt(session, local, 40_000)).toBeNull();
  });

  it("never asks about the same job twice", () => {
    markAsked(local, 1);
    recordPostingOpen(session, job(1, 0));
    expect(takeEligiblePrompt(session, local, 20_000)).toBeNull();
  });

  it("asks only about the latest posting opened", () => {
    recordPostingOpen(session, job(1, 0));
    recordPostingOpen(session, job(2, 5_000));
    expect(takeEligiblePrompt(session, local, 30_000)?.jobId).toBe(2);
  });

  it("survives corrupt storage", () => {
    session.setItem("swejobs.apply-prompt.pending", "{not json");
    local.setItem("swejobs.apply-prompt.asked", "oops");
    expect(takeEligiblePrompt(session, local, 30_000)).toBeNull();
    recordPostingOpen(session, job(3, 0));
    expect(takeEligiblePrompt(session, local, 30_000)?.jobId).toBe(3);
  });

  it("remembers at most 500 asked jobs", () => {
    for (let id = 1; id <= 501; id += 1) markAsked(local, id);
    const asked = JSON.parse(local.getItem("swejobs.apply-prompt.asked") ?? "[]") as number[];
    expect(asked).toHaveLength(500);
    expect(asked).not.toContain(1);
    expect(asked).toContain(501);
  });
});
