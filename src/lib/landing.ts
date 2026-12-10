import type { Tag } from "@/components/jobs/TagLine";
import { experienceLabel, experienceTier, type ExperienceFields } from "@/lib/experienceTier";
import { jobCountry } from "@/lib/jobCountry";
import { deadlineShort, listLocationHint } from "@/lib/jobListDisplay";

// The count includes roles flagged "Check: may need Swedish" (Explore shows the same number), so the promise says so.
const PROMISE = "None require Swedish, citizenship or clearance; roles that might are marked. Checked every 3 hours.";

/** The landing page's subhead and button, with today's count when there is one. */
export function landingCopy(count: number | undefined): { subhead: string; cta: string } {
  if (count === undefined || !Number.isFinite(count) || count <= 0) return { subhead: PROMISE, cta: "Browse roles" };
  const n = Math.floor(count).toLocaleString("en-US");
  const noun = count === 1 ? "role" : "roles";
  return { subhead: `${n} open ${noun} today. ${PROMISE}`, cta: `Browse ${n} ${noun}` };
}

function closesWithinWeek(deadline: string | null | undefined, now: Date): boolean {
  if (!deadline) return false;
  const day = new Date(`${deadline.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(day.getTime())) return false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((day.getTime() - today.getTime()) / 86_400_000);
  return days >= 0 && days <= 7;
}

/** Plain-text facts for a role on the landing page: experience, where, and a deadline inside a week. */
export function landingTags(
  job: ExperienceFields & { municipality?: string | null; remote_flag?: boolean | null; application_deadline?: string | null },
  now: Date = new Date(),
): Tag[] {
  const tags: Tag[] = [];
  const level = experienceLabel(experienceTier(job));
  if (level) tags.push({ key: "level", label: level });
  const where = listLocationHint(job);
  if (where) tags.push({ key: "where", label: where });
  const deadline = closesWithinWeek(job.application_deadline, now) ? deadlineShort(job.application_deadline, now) : null;
  if (deadline) tags.push({ key: "deadline", label: deadline, tone: "soon" });
  return tags;
}

export const LANDING_PICKS = 5;

/**
 * The newest roles a junior can go for: senior and mid-level roles never make the front page.
 * The headline promises Sweden, so Swedish roles come first; other Nordic roles only fill the gaps, newest first.
 */
export function landingPicks<T extends ExperienceFields>(jobs: T[]): T[] {
  const open = jobs.filter((job) => experienceTier(job) < 3);
  const swedish = open.filter((job) => jobCountry(job) === "SE");
  const nordic = open.filter((job) => jobCountry(job) !== "SE" && jobCountry(job) !== "XX");
  return [...swedish, ...nordic].slice(0, LANDING_PICKS);
}
