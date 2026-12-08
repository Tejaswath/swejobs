/** What needs doing today: follow-ups that are due and roles closing this week. */
import { toLocalIsoDate } from "@/lib/outreach";

export type FollowUp = { kind: "application" | "outreach"; id: string; title: string; company: string; dueLabel: string };

const FOLLOW_UP_AFTER_DAYS = 7;

export function followUpsDue(
  apps: Array<{ id: string; status: string; company: string; job_title: string; applied_at: string; updated_at: string }>,
  touches: Array<{
    id: string;
    recruiter_id: string;
    sent_at: string;
    follow_up_on: string | null;
    replied_at: string | null;
    recruiter_name: string;
    company: string;
  }>,
  now: Date = new Date(),
): FollowUp[] {
  const items: FollowUp[] = [];
  for (const app of apps) {
    if (app.status !== "applied") continue;
    const updated = Date.parse(app.updated_at);
    if (!Number.isFinite(updated)) continue;
    const days = Math.floor((now.getTime() - updated) / 86_400_000);
    if (days >= FOLLOW_UP_AFTER_DAYS) {
      items.push({ kind: "application", id: app.id, title: app.job_title, company: app.company, dueLabel: `No reply in ${days} days` });
    }
  }
  const today = toLocalIsoDate(now);
  // Only the latest message to each contact counts: a later follow-up or reply supersedes earlier ones.
  const latest = new Map<string, (typeof touches)[number]>();
  for (const touch of touches) {
    const current = latest.get(touch.recruiter_id);
    if (!current || touch.sent_at > current.sent_at) latest.set(touch.recruiter_id, touch);
  }
  for (const touch of latest.values()) {
    if (touch.replied_at || !touch.follow_up_on || touch.follow_up_on > today) continue;
    items.push({
      kind: "outreach",
      id: touch.id,
      title: touch.recruiter_name,
      company: touch.company,
      dueLabel: touch.follow_up_on === today ? "Follow up today" : "Follow-up overdue",
    });
  }
  return items;
}

export function closingThisWeek<T extends { id: number; application_deadline: string | null }>(
  jobs: T[],
  appliedJobIds: Set<number>,
  now: Date = new Date(),
): T[] {
  const today = toLocalIsoDate(now);
  const limit = toLocalIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7));
  return jobs
    .filter((job) => {
      const deadline = job.application_deadline?.slice(0, 10);
      return !!deadline && deadline >= today && deadline <= limit && !appliedJobIds.has(job.id);
    })
    .sort((a, b) => String(a.application_deadline).localeCompare(String(b.application_deadline)));
}

export function greetingFor(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}
