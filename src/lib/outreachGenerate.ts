/** Rules for "Generate drafts" and for applying Gmail status back onto outreach rows. */
import type { StatusResult } from "./appsScript";
import { addWorkingDays, toLocalIsoDate } from "./outreach";

export type GenerateRow = {
  id: string;
  email: string;
  email_confidence: string;
  score: number;
  status: string;
  drafted_at: string | null;
  gmail_draft_id: string | null;
  gmail_thread_id: string | null;
  sent_at: string | null;
  replied_at: string | null;
};

export const FOLLOW_UP_WORKING_DAYS = 3;

export function capRemaining(rows: GenerateRow[], cap: number, today: Date): number {
  const day = toLocalIsoDate(today);
  const usedToday = rows.filter((row) => row.drafted_at && toLocalIsoDate(new Date(row.drafted_at)) === day).length;
  return Math.max(0, cap - usedToday);
}

/** Best queued rows first; skips low confidence, empty emails and anyone already drafted or emailed. */
export function pickRowsToDraft<T extends GenerateRow>(rows: T[], n: number, capLeft: number): T[] {
  const limit = Math.min(n, capLeft);
  if (limit <= 0) return [];
  const contacted = new Set(
    rows.filter((row) => row.status !== "queued" && row.email).map((row) => row.email.trim().toLowerCase()),
  );
  const picked: T[] = [];
  const candidates = rows
    .filter((row) => row.status === "queued" && row.email.trim() && row.email_confidence !== "low")
    .sort((a, b) => b.score - a.score);
  for (const row of candidates) {
    const email = row.email.trim().toLowerCase();
    if (contacted.has(email)) continue;
    contacted.add(email);
    picked.push(row);
    if (picked.length >= limit) break;
  }
  return picked;
}

export type StatusPatch = {
  status?: string;
  sent_at?: string;
  replied_at?: string;
  follow_up_on?: string;
  gmail_draft_id?: null;
  gmail_message_id?: null;
  gmail_thread_id?: null;
  drafted_at?: null;
};

export function statusPatch(row: GenerateRow, status: StatusResult): StatusPatch | null {
  if (status.repliedAt && row.status !== "replied") {
    return { status: "replied", replied_at: status.repliedAt };
  }
  if (row.status === "drafted") {
    if (status.sentAt) {
      return {
        status: "sent",
        sent_at: status.sentAt,
        follow_up_on: toLocalIsoDate(addWorkingDays(new Date(status.sentAt), FOLLOW_UP_WORKING_DAYS)),
      };
    }
    if (!status.draftExists) {
      // Deleted in Gmail without sending: back to the queue.
      return { status: "queued", gmail_draft_id: null, gmail_message_id: null, gmail_thread_id: null, drafted_at: null };
    }
  }
  return null;
}
