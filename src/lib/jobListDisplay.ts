import { placesIn } from "@/lib/samePlace";
import { glossTitle } from "./titleGlossary";

const EARLY_CAREER_LABELS = {
  confirmed_graduate: "confirmed graduate",
  junior: "junior",
  unknown_possible: "experience unspecified",
  stretch: "stretch",
} as const;

type CareerBucket = keyof typeof EARLY_CAREER_LABELS;

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function listCareerLabel(lens: string, careerBucket: CareerBucket, stage: string): string | null {
  if (lens === "graduate_trainee") {
    if (careerBucket === "confirmed_graduate" || careerBucket === "junior") {
      return EARLY_CAREER_LABELS[careerBucket];
    }
    return null;
  }
  if (careerBucket !== "stretch" && careerBucket !== "unknown_possible") {
    return EARLY_CAREER_LABELS[careerBucket];
  }
  if (stage !== "unknown") return stage;
  return null;
}

export function listLocationHint(job: { municipality?: string | null; remote_flag?: boolean | null }): string | null {
  const city = job.municipality?.trim() || null;
  if (job.remote_flag) return city && placesIn(city).length ? `Remote · ${city}` : "Remote";
  return city;
}

export function deadlineShowsInList(deadline: string | null | undefined): boolean {
  if (!deadline) return false;
  const parsed = new Date(`${deadline}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return false;
  const today = startOfLocalDay(new Date());
  const targetDay = startOfLocalDay(parsed);
  const diffDays = Math.floor((targetDay.getTime() - today.getTime()) / 86_400_000);
  return diffDays <= 7;
}

export function deadlineUrgencyClass(deadline: string | null | undefined): string | null {
  if (!deadlineShowsInList(deadline)) return null;
  const parsed = new Date(`${deadline}T00:00:00`);
  const today = startOfLocalDay(new Date());
  const targetDay = startOfLocalDay(parsed);
  const diffDays = Math.floor((targetDay.getTime() - today.getTime()) / 86_400_000);
  // Red only when it is genuinely urgent (today, tomorrow, the day after); otherwise plain text.
  if (diffDays <= 2) return "border-danger/30 text-danger";
  return null;
}

export type DeadlineTone = "urgent" | "soon" | "normal" | "none";

export interface JobTimingSummary {
  /** e.g. "Apply by Wed 10 Dec · 2 days left", "Closes today", "No deadline listed" */
  deadlineLabel: string;
  deadlineTone: DeadlineTone;
  /** e.g. "Posted today", "Posted 3 days ago", "Posted 10 weeks ago" */
  postedLabel: string | null;
  /** Long-open posting with no deadline: likely still open, but worth checking before investing time. */
  possiblyStale: boolean;
}

const STALE_AFTER_DAYS = 45;

function parseDay(value: string | null | undefined, dateOnly: boolean): Date | null {
  if (!value) return null;
  const parsed = new Date(dateOnly ? `${String(value).slice(0, 10)}T00:00:00` : value);
  return Number.isNaN(parsed.getTime()) ? null : startOfLocalDay(parsed);
}

function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

function postedAgo(days: number): string {
  if (days <= 0) return "Posted today";
  if (days === 1) return "Posted yesterday";
  if (days < 14) return `Posted ${days} days ago`;
  if (days < 60) return `Posted ${Math.floor(days / 7)} weeks ago`;
  return `Posted ${Math.floor(days / 30)} months ago`;
}

export function jobTimingSummary(
  deadline: string | null | undefined,
  publishedAt: string | null | undefined,
  now: Date = new Date(),
): JobTimingSummary {
  const today = startOfLocalDay(now);
  const deadlineDay = parseDay(deadline, true);
  const publishedDay = parseDay(publishedAt, false);
  const postedDays = publishedDay ? daysBetween(publishedDay, today) : null;

  let deadlineLabel = "No deadline listed";
  let deadlineTone: DeadlineTone = "none";
  if (deadlineDay) {
    const left = daysBetween(today, deadlineDay);
    const dateText = deadlineDay.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
    if (left < 0) {
      deadlineLabel = `Closed ${dateText}`;
      deadlineTone = "urgent";
    } else if (left === 0) {
      deadlineLabel = `Closes today (${dateText})`;
      deadlineTone = "urgent";
    } else if (left === 1) {
      deadlineLabel = `Closes tomorrow (${dateText})`;
      deadlineTone = "urgent";
    } else {
      deadlineLabel = `Apply by ${dateText} · ${left} days left`;
      deadlineTone = left <= 2 ? "urgent" : left <= 7 ? "soon" : "normal";
    }
  }

  return {
    deadlineLabel,
    deadlineTone,
    postedLabel: postedDays === null ? null : postedAgo(postedDays),
    possiblyStale: !deadlineDay && postedDays !== null && postedDays > STALE_AFTER_DAYS,
  };
}

export type PostedWithin = "any" | "24h" | "3d" | "7d" | "14d" | "30d";

export const POSTED_WITHIN_OPTIONS: Array<{ id: PostedWithin; label: string }> = [
  { id: "24h", label: "Last 24 hours" },
  { id: "3d", label: "Last 3 days" },
  { id: "7d", label: "Last 7 days" },
  { id: "14d", label: "Last 2 weeks" },
  { id: "30d", label: "Last 30 days" },
  { id: "any", label: "Any time" },
];

const POSTED_WITHIN_HOURS: Record<Exclude<PostedWithin, "any">, number> = {
  "24h": 24,
  "3d": 72,
  "7d": 168,
  "14d": 336,
  "30d": 720,
};

function hoursSince(publishedAt: string | null | undefined, now: Date): number | null {
  if (!publishedAt) return null;
  const timestamp = Date.parse(publishedAt);
  if (!Number.isFinite(timestamp)) return null;
  return Math.max(0, (now.getTime() - timestamp) / 3_600_000);
}

/** Compact age for list cards: "now", "3h", "2d", "2w", "2mo". */
export function postedAgeShort(publishedAt: string | null | undefined, now: Date = new Date()): string | null {
  const hours = hoursSince(publishedAt, now);
  if (hours === null) return null;
  if (hours < 1) return "<1h";
  const days = Math.floor(hours / 24);
  if (days < 1) return `${Math.floor(hours)}h`;
  if (days < 14) return `${days}d`;
  if (days < 60) return `${Math.floor(days / 7)}w`;
  return `${Math.floor(days / 30)}mo`;
}

export function isNewPosting(publishedAt: string | null | undefined, now: Date = new Date()): boolean {
  const hours = hoursSince(publishedAt, now);
  return hours !== null && hours < 24;
}

export type FreshnessGroup = "today" | "week" | "earlier";

/** Section of the newest-first list a posting falls in: last 24 hours, last 7 days, or older/undated. */
export function freshnessGroup(publishedAt: string | null | undefined, now: Date = new Date()): FreshnessGroup {
  const hours = hoursSince(publishedAt, now);
  if (hours === null) return "earlier";
  if (hours < 24) return "today";
  return hours < 168 ? "week" : "earlier";
}

export function passesPostedWithin(
  publishedAt: string | null | undefined,
  window: PostedWithin,
  now: Date = new Date(),
): boolean {
  if (window === "any") return true;
  const hours = hoursSince(publishedAt, now);
  return hours !== null && hours <= POSTED_WITHIN_HOURS[window];
}

/** Short deadline wording for list badges and the role details section. */
export function formatDeadlineDisplay(deadline: string | null | undefined): string {
  if (!deadline) return "Deadline not listed";
  const parsed = new Date(`${deadline}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return "Deadline not listed";

  const today = startOfLocalDay(new Date());
  const targetDay = startOfLocalDay(parsed);
  const diffDays = Math.floor((targetDay.getTime() - today.getTime()) / 86_400_000);

  if (diffDays <= 0) return "Closes today";
  if (diffDays === 1) return "Closes tomorrow";
  return `Closes ${targetDay.toLocaleDateString("en-SE", { month: "long", day: "numeric" })}`;
}

/** Short deadline for rows: "Closes today", "Closes Fri" this week, "Closes 24 Dec" later; null when unknown or past. */
export function deadlineShort(deadline: string | null | undefined, now: Date = new Date()): string | null {
  if (!deadline) return null;
  const parsed = new Date(`${deadline.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = startOfLocalDay(now);
  const targetDay = startOfLocalDay(parsed);
  const diffDays = Math.round((targetDay.getTime() - today.getTime()) / 86_400_000);
  if (diffDays < 0) return null;
  if (diffDays === 0) return "Closes today";
  if (diffDays === 1) return "Closes tomorrow";
  if (diffDays <= 6) return `Closes ${targetDay.toLocaleDateString("en-GB", { weekday: "short" })}`;
  return `Closes ${targetDay.getDate()} ${targetDay.toLocaleDateString("en-GB", { month: "short" })}`;
}

/** English headline for Swedish-language postings when we have one. */
export function jobDisplayTitle(job: { headline: string; headline_en?: string | null; lang?: string | null }): string {
  if (job.lang !== "sv") return job.headline;
  return job.headline_en || glossTitle(job.headline) || job.headline;
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Applied ✓ 10 Dec" (with the year when it isn't this year); just "Applied ✓" when the date is unknown. */
export function appliedOnLabel(appliedAt: string | null | undefined, now: Date = new Date()): string {
  if (!appliedAt) return "Applied ✓";
  // A bare date is a calendar day, not midnight UTC.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(appliedAt) ? new Date(`${appliedAt}T00:00:00`) : new Date(appliedAt);
  if (Number.isNaN(date.getTime())) return "Applied ✓";
  const day = `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
  return `Applied ✓ ${date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`}`;
}

/**
 * The job board's own deadline when the ad states an earlier one (the pipeline then uses the ad's date
 * and keeps the board's as `deadline:listed:YYYY-MM-DD`). Null when the two agree.
 */
export function listedDeadline(reasonCodes: readonly string[] | null | undefined): string | null {
  for (const code of reasonCodes ?? []) {
    const match = /^deadline:listed:(\d{4}-\d{2}-\d{2})$/.exec(code);
    if (match) return match[1];
  }
  return null;
}
