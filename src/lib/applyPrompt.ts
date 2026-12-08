/**
 * "Did you apply?" prompt state. When the user opens a posting on the company site and later comes back,
 * SweJobs asks once whether they applied, so the tracker stays current without manual bookkeeping.
 * All state is browser-local (session for the pending job, local for the asked list).
 */

export type PendingApply = { jobId: number; title: string; company: string; url: string | null; at: number };
export type KV = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const PENDING_KEY = "swejobs.apply-prompt.pending";
const ASKED_KEY = "swejobs.apply-prompt.asked";
const ASKED_LIMIT = 500;

function readJson(storage: KV, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readAsked(local: KV): number[] {
  const value = readJson(local, ASKED_KEY);
  return Array.isArray(value) ? value.filter((id): id is number => typeof id === "number") : [];
}

function isPendingApply(value: unknown): value is PendingApply {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.jobId === "number" && typeof candidate.at === "number" && typeof candidate.title === "string";
}

export function recordPostingOpen(session: KV, job: PendingApply): void {
  session.setItem(PENDING_KEY, JSON.stringify(job));
}

export function takeEligiblePrompt(session: KV, local: KV, now: number, minAwayMs = 15_000): PendingApply | null {
  const pending = readJson(session, PENDING_KEY);
  if (!isPendingApply(pending)) return null;
  if (now - pending.at < minAwayMs) return null;
  session.removeItem(PENDING_KEY);
  if (readAsked(local).includes(pending.jobId)) return null;
  return pending;
}

export function markAsked(local: KV, jobId: number): void {
  const asked = readAsked(local).filter((id) => id !== jobId);
  asked.push(jobId);
  local.setItem(ASKED_KEY, JSON.stringify(asked.slice(-ASKED_LIMIT)));
}
