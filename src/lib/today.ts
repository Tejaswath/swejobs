/** What needs doing today: one queue, most urgent first (UX overhaul, Dec 2026). */
import type { Tag } from "@/components/jobs/TagLine";
import { deadlineShort, postedAgeShort } from "@/lib/jobListDisplay";
import { followUpState } from "@/lib/followUp";
import { jobCountry, type CountryCode } from "@/lib/jobCountry";
import { toLocalIsoDate } from "@/lib/outreach";
import { safeExternalHref } from "@/lib/safeUrl";

export type FollowUp = {
  kind: "application" | "outreach";
  id: string;
  title: string;
  company: string;
  dueLabel: string;
  /** For a message follow-up: the person, so the reminder opens their sheet. */
  contactId?: string;
};

export { FOLLOW_UP_AFTER_DAYS } from "@/lib/followUp";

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
    const state = followUpState(app, now);
    if (state?.due) {
      items.push({ kind: "application", id: app.id, title: app.job_title, company: app.company, dueLabel: `No reply in ${state.daysWaiting} days` });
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
      contactId: touch.recruiter_id,
      title: touch.recruiter_name,
      company: touch.company,
      dueLabel: touch.follow_up_on === today ? "Follow up today" : "Follow-up overdue",
    });
  }
  return items;
}

/** "Closing this week" means the next seven days, on Today and in Explore alike: the last day, as YYYY-MM-DD. */
export function closingWeekEnd(now: Date = new Date()): string {
  return toLocalIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7));
}

/**
 * Whether Explore, with your settings, would list a role: one of your countries, and no consultancy unless you
 * include them. Today's closing list uses this so its count matches what "See all" opens.
 */
export function closingShownInExplore(
  job: { reason_codes?: readonly string[] | null; consultancy_flag?: unknown; is_direct_company_source?: unknown },
  prefs: { countries: readonly CountryCode[]; hideConsultancies: boolean },
): boolean {
  if (!prefs.countries.includes(jobCountry(job))) return false;
  const consultancy = job.consultancy_flag === true && job.is_direct_company_source !== true;
  return !(prefs.hideConsultancies && consultancy);
}

export function closingThisWeek<T extends { id: number; application_deadline: string | null }>(
  jobs: T[],
  appliedJobIds: Set<number>,
  now: Date = new Date(),
): T[] {
  const today = toLocalIsoDate(now);
  const limit = closingWeekEnd(now);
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

const DAY_MS = 86_400_000;

function localDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function parseLocalDate(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function daysUntil(value: string | null | undefined, now: Date): number | null {
  const date = parseLocalDate(value);
  return date ? Math.round((localDay(date) - localDay(now)) / DAY_MS) : null;
}

/** "Thursday 10 Dec" and "67 days to 15 Feb · 7 applied this week". */
export function todayHeader({
  now,
  deadline,
  appliedThisWeek,
  interviewing,
}: {
  now: Date;
  /** Your own search deadline (a permit's end date, say), as YYYY-MM-DD. */
  deadline: string | null | undefined;
  appliedThisWeek: number;
  interviewing: number;
}): { title: string; detail: string } {
  const title = `${now.toLocaleDateString("en-GB", { weekday: "long" })} ${now.getDate()} ${now.toLocaleDateString("en-GB", { month: "short" })}`;
  const parts: string[] = [];
  const days = daysUntil(deadline, now);
  const deadlineDate = parseLocalDate(deadline);
  if (days !== null && days >= 0 && deadlineDate) {
    const label = `${deadlineDate.getDate()} ${deadlineDate.toLocaleDateString("en-GB", { month: "short" })}`;
    parts.push(days === 0 ? `${label} is today` : `${days} day${days === 1 ? "" : "s"} to ${label}`);
  }
  parts.push(appliedThisWeek > 0 ? `${appliedThisWeek} applied this week` : "No applications yet this week");
  if (interviewing > 0) parts.push(`${interviewing} interviewing`);
  return { title, detail: parts.join(" · ") };
}

/** A role as the queue needs it; the page fills in the display name, link and tags. */
export type QueueJob = {
  id: number;
  title: string;
  company: string;
  /** Where Apply goes: the email or posting link (applyHref), else the source URL. */
  applyUrl: string | null;
  sourceUrl: string | null;
  deadline: string | null;
  publishedAt: string | null;
  tags: Tag[];
};

export type QueueDraft = { id: string; company: string; person: string | null; draftUrl: string };

export type QueueItem = {
  key: string;
  title: string;
  subtitle: string;
  /** For the logo. */
  company: string;
  /** Posted since your last visit: the accent dot. */
  isNew: boolean;
  meta: string | null;
  metaTone: "soon" | null;
  /** Where the row itself opens (in the app); null when the action is the only link. */
  open: string | null;
  /** The role behind a job row, so Today can ask "Did you apply?" after its Apply link. */
  jobId?: number;
  /** The row's one action. */
  action: { label: string; href: string; external: boolean };
  sourceUrl: string | null;
  tags: Tag[];
};

export type QueueSection = {
  id: "closing" | "ready" | "decide" | "follow_up" | "new";
  title: string;
  items: QueueItem[];
  /** When the section was cut short: where the rest are. */
  more?: { label: string; href: string };
};

export const NEW_MATCHES_LIMIT = 10;
export const CLOSING_LIMIT = 5;

const needsCheck = (job: QueueJob) => job.tags.some((tag) => tag.tone === "check");
const DECIDE_AFTER_MS = DAY_MS;

function jobItem(job: QueueJob, meta: string | null, metaTone: "soon" | null, isNew = false): QueueItem {
  const href = safeExternalHref(job.applyUrl) ?? safeExternalHref(job.sourceUrl);
  return {
    key: `job-${job.id}`,
    title: job.title,
    subtitle: job.company,
    company: job.company,
    isNew,
    meta,
    metaTone,
    open: `/jobs?selected=${job.id}`,
    jobId: job.id,
    action: href ? { label: "Apply", href, external: true } : { label: "Open", href: `/jobs?selected=${job.id}`, external: false },
    sourceUrl: job.sourceUrl,
    tags: job.tags,
  };
}

/**
 * Everything waiting on you, most urgent first: Closes this week · Ready to send · Decide · Follow up · New matches.
 * Each role appears once, in its most urgent section. Sections with nothing in them are left out.
 */
export function buildTodayQueue(
  input: {
    closing: QueueJob[];
    drafts: QueueDraft[];
    /** `active: false` when the posting has been taken down. */
    saved: Array<{ savedAt: string | null; job: QueueJob; active?: boolean }>;
    followUps: FollowUp[];
    fresh: QueueJob[];
  },
  now: Date = new Date(),
  { lastVisit = null }: { lastVisit?: string | null } = {},
): QueueSection[] {
  const seen = new Set<number>();
  const take = (job: QueueJob) => {
    if (seen.has(job.id)) return false;
    seen.add(job.id);
    return true;
  };

  // Roles you can surely apply to before ones to check first; deadline order otherwise (the sort is stable).
  const closingAll = [...input.closing].sort((a, b) => Number(needsCheck(a)) - Number(needsCheck(b))).filter((job) => !seen.has(job.id));
  const shownClosing = closingAll.slice(0, CLOSING_LIMIT).filter(take);
  // The rest of this week's closing roles sit behind "See all": kept out of New matches, but a saved one still asks you to decide.
  const closingOverflow = new Set(closingAll.slice(CLOSING_LIMIT).map((job) => job.id));
  const closing = shownClosing.map((job) => jobItem(job, deadlineShort(job.deadline, now), "soon"));

  const ready: QueueItem[] = input.drafts.map((draft) => ({
    key: `draft-${draft.id}`,
    title: draft.company,
    subtitle: draft.person ? `To ${draft.person}` : "Draft in Gmail",
    company: draft.company,
    isNew: false,
    meta: null,
    metaTone: null,
    open: null,
    action: { label: "Open draft", href: draft.draftUrl, external: true },
    sourceUrl: null,
    tags: [],
  }));

  const decide = input.saved
    .filter(({ job, active }) => active !== false && (daysUntil(job.deadline, now) ?? 0) >= 0)
    .filter(({ savedAt }) => {
      const at = savedAt ? Date.parse(savedAt) : Number.NaN;
      return Number.isFinite(at) && now.getTime() - at >= DECIDE_AFTER_MS;
    })
    .filter(({ job }) => take(job))
    .map(({ savedAt, job }) => {
      const days = Math.max(1, Math.floor((now.getTime() - Date.parse(savedAt as string)) / DAY_MS));
      return jobItem(job, `Saved ${days} day${days === 1 ? "" : "s"} ago`, null);
    });

  const followUp: QueueItem[] = input.followUps.map((item) => ({
    key: `${item.kind}-${item.id}`,
    title: item.title,
    subtitle: item.company,
    company: item.company,
    isNew: false,
    meta: item.dueLabel,
    metaTone: null,
    open: null,
    action: {
      label: "Follow up",
      href:
        item.kind === "outreach"
          ? item.contactId
            ? `/people?contact=${encodeURIComponent(item.contactId)}`
            : "/people"
          : "/applications?stage=applied",
      external: false,
    },
    sourceUrl: null,
    tags: [],
  }));

  const fresh = input.fresh
    .filter((job) => !closingOverflow.has(job.id))
    .filter(take)
    .slice(0, NEW_MATCHES_LIMIT)
    .map((job) => {
      const days = daysUntil(job.deadline, now);
      const isNew = !!lastVisit && !!job.publishedAt && job.publishedAt > lastVisit;
      return days !== null && days >= 0 && days <= 7
        ? jobItem(job, deadlineShort(job.deadline, now), "soon", isNew)
        : jobItem(job, postedAgeShort(job.publishedAt, now), null, isNew);
    });

  const sections: QueueSection[] = [
    {
      id: "closing",
      title: "Closes this week",
      items: closing,
      ...(closingAll.length > CLOSING_LIMIT
        ? { more: { label: `See all ${closingAll.length} closing this week`, href: "/jobs?deadline=week" } }
        : {}),
    },
    { id: "ready", title: "Ready to send", items: ready },
    { id: "decide", title: "Decide", items: decide },
    { id: "follow_up", title: "Follow up", items: followUp },
    { id: "new", title: "New matches", items: fresh },
  ];
  return sections.filter((section) => section.items.length > 0);
}
