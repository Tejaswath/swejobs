import { describe, expect, it, vi } from "vitest";

import { createAppsScriptClient, gmailComposeUrl, gmailDraftUrl } from "./appsScript";

function fakeFetch(response: unknown) {
  return vi.fn(async () => ({ ok: true, json: async () => response })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe("createAppsScriptClient", () => {
  it("passes on the script's version", async () => {
    const client = createAppsScriptClient("https://script.google.com/macros/s/abc/exec", "s3cret", fakeFetch({ ok: true, email: "me@gmail.com", version: "2026-12-14" }));
    expect((await client.ping()).version).toBe("2026-12-14");
  });

  it("posts text/plain JSON with the action and secret", async () => {
    const fetchImpl = fakeFetch({ ok: true, email: "me@gmail.com" });
    const client = createAppsScriptClient("https://script.google.com/macros/s/abc/exec", "s3cret", fetchImpl);
    // Scripts older than 2026-12-14 send no version.
    expect(await client.ping()).toEqual({ ok: true, email: "me@gmail.com", version: null });
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://script.google.com/macros/s/abc/exec");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("text/plain;charset=utf-8");
    expect(JSON.parse(init.body)).toEqual({ action: "ping", secret: "s3cret" });
  });

  it("maps a mixed createDrafts result", async () => {
    const fetchImpl = fakeFetch({
      ok: true,
      results: [
        { key: "a", draftId: "r-1", messageId: "m1", threadId: "t1" },
        { key: "b", error: "Invalid email" },
      ],
    });
    const client = createAppsScriptClient("https://x/exec", "s", fetchImpl);
    const results = await client.createDrafts([
      { key: "a", to: "a@x.io", subject: "s", html: "<p>h</p>", text: "h" },
      { key: "b", to: "bad", subject: "s", html: "<p>h</p>", text: "h" },
    ]);
    expect(results).toEqual([
      { key: "a", draftId: "r-1", messageId: "m1", threadId: "t1" },
      { key: "b", error: "Invalid email" },
    ]);
    expect(JSON.parse((fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body).drafts).toHaveLength(2);
  });

  it("throws a readable error when the script refuses", async () => {
    const client = createAppsScriptClient("https://x/exec", "wrong", fakeFetch({ ok: false, error: "Bad secret" }));
    await expect(client.status([])).rejects.toThrow("Bad secret");
  });

  it("says how to fix a secret that doesn't match", async () => {
    const client = createAppsScriptClient("https://x/exec", "wrong", fakeFetch({ ok: false, error: "Bad secret" }));
    await expect(client.ping()).rejects.toThrow("SWEJOBS_SECRET in the script doesn't match");
  });
});

describe("gmailDraftUrl", () => {
  it("opens the draft in Gmail compose", () => {
    expect(gmailDraftUrl("18c2f")).toBe("https://mail.google.com/mail/u/0/#drafts?compose=18c2f");
  });

  it("opens the mailbox the script runs as, not the first signed-in account", () => {
    expect(gmailDraftUrl("18c2f", "me@gmail.com")).toBe("https://mail.google.com/mail/?authuser=me%40gmail.com#drafts?compose=18c2f");
  });
});

describe("gmailComposeUrl", () => {
  it("composes from the script's account when it is known", () => {
    expect(gmailComposeUrl("a@x.io", "Hi", "Body", "me@gmail.com")).toMatch(/^https:\/\/mail\.google\.com\/mail\/\?authuser=me%40gmail\.com&view=cm/);
  });

  it("falls back to the first account", () => {
    expect(gmailComposeUrl("a@x.io", "Hi", "Body")).toMatch(/^https:\/\/mail\.google\.com\/mail\/u\/0\/\?view=cm/);
  });
});
