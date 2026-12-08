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
  if (job.remote_flag) return "Remote";
  return job.municipality?.trim() || null;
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
  if (diffDays <= 0) return "border-rose-500/40 bg-rose-500/10 text-rose-100";
  return "border-orange-500/35 bg-orange-500/10 text-orange-100";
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
      deadlineTone = left <= 7 ? "soon" : "normal";
    }
  }

  return {
    deadlineLabel,
    deadlineTone,
    postedLabel: postedDays === null ? null : postedAgo(postedDays),
    possiblyStale: !deadlineDay && postedDays !== null && postedDays > STALE_AFTER_DAYS,
  };
}
