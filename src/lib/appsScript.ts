/**
 * Client for the owner's own Google Apps Script (extension/apps-script/Code.gs), deployed as a web app.
 * It creates drafts in the owner's Gmail and reports whether they were sent or answered. It never sends.
 * text/plain keeps the request "simple", so the browser sends no CORS preflight.
 */

export type DraftAttachment = { name: string; mimeType: string; base64: string };
export type DraftRequest = {
  key: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Needs the 2026-12-10 script; older scripts ignore it and return no `attached`. */
  attachments?: DraftAttachment[];
};
export type DraftResult = {
  key: string;
  draftId?: string;
  messageId?: string;
  threadId?: string;
  attached?: number;
  error?: string;
};
export type StatusRequest = { key: string; draftId: string | null; threadId: string | null };
export type StatusResult = { key: string; draftExists: boolean; sentAt: string | null; repliedAt: string | null };

export function createAppsScriptClient(url: string, secret: string, fetchImpl: typeof fetch = fetch) {
  async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, secret, ...payload }),
    });
    if (!response.ok) throw new Error(`Gmail script returned ${response.status}`);
    const body = (await response.json()) as { ok?: boolean; error?: string } & T;
    if (!body.ok) {
      if (body.error === "Bad secret") {
        throw new Error("Bad secret: SWEJOBS_SECRET in the script doesn't match the one shown here. Copy it again into Script properties.");
      }
      throw new Error(body.error || "Gmail script refused the request");
    }
    return body;
  }

  return {
    /** `version` is missing from scripts older than 2026-12-14 (those can't be told apart from pre-attachment ones). */
    ping: async () => {
      const body = await call<{ email: string; version?: string }>("ping");
      return { ok: true, email: body.email, version: body.version ?? null };
    },
    createDrafts: async (drafts: DraftRequest[]) => (await call<{ results: DraftResult[] }>("createDrafts", { drafts })).results,
    status: async (items: StatusRequest[]) => (await call<{ results: StatusResult[] }>("status", { items })).results,
  };
}

export type AppsScriptClient = ReturnType<typeof createAppsScriptClient>;

/**
 * Gmail for the account the script runs as. ?authuser=<email> picks that mailbox even when it isn't
 * Chrome's first account (/mail/u/<email>/ gives Gmail's 404). Without an account: /u/0/, the first one.
 */
function gmailBase(account?: string | null, hasQuery = false): string {
  if (!account) return `https://mail.google.com/mail/u/0/${hasQuery ? "?" : ""}`;
  return `https://mail.google.com/mail/?authuser=${encodeURIComponent(account)}${hasQuery ? "&" : ""}`;
}

/** Opens the draft in Gmail's compose window, where Mailsuite and Snov.io add their trackers on Send. */
export function gmailDraftUrl(messageId: string, account?: string | null): string {
  return `${gmailBase(account)}#drafts?compose=${encodeURIComponent(messageId)}`;
}

/** Fallback without the script: a prefilled Gmail compose window (trackers still work when sent from there). */
export function gmailComposeUrl(to: string, subject: string, body: string, account?: string | null): string {
  const params = new URLSearchParams({ view: "cm", fs: "1", to, su: subject, body });
  return `${gmailBase(account, true)}${params.toString()}`;
}
