import type { Consultancy } from "./consultancies";
import { earlyCareerBucket, hasDefaultRestriction, hasSeniorRoleSignal } from "./jobEligibility";
import { freshnessGroup } from "./jobListDisplay";

/** The lean job shape the consultancy view reads (no description). */
export type ConsultancyJob = {
  id: number | string;
  headline: string;
  headline_en: string | null;
  lang: string | null;
  company_canonical: string | null;
  employer_name: string | null;
  published_at: string | null;
  application_deadline: string | null;
  source_url: string | null;
  municipality: string | null;
  career_stage: string | null;
  career_stage_confidence: number | null;
  years_required_min: number | null;
  is_grad_program: boolean | null;
  swedish_required: boolean | null;
  citizenship_required: boolean | null;
  security_clearance_required: boolean | null;
};

export type RankedConsultancyJob = {
  job: ConsultancyJob;
  /** Needs Swedish, citizenship or clearance. Kept visible, sorted last. */
  restricted: boolean;
  /** 0 graduate programme, 1 junior, 2 level not stated. */
  tier: 0 | 1 | 2;
  closingSoon: boolean;
};

export type ConsultancyRow = {
  entry: Consultancy;
  jobs: RankedConsultancyJob[];
  best: RankedConsultancyJob | null;
  /** Junior-friendly jobs you can apply to without a restriction. */
  openCount: number;
  contacted: boolean;
};

const FRESHNESS_ORDER = { today: 0, week: 1, earlier: 2 } as const;
const CLOSING_SOON_MS = 7 * 86_400_000;

function tierOf(job: ConsultancyJob): 0 | 1 | 2 | 3 {
  if (hasSeniorRoleSignal(job)) return 3;
  const bucket = earlyCareerBucket(job);
  return bucket === "confirmed_graduate" ? 0 : bucket === "junior" ? 1 : bucket === "unknown_possible" ? 2 : 3;
}

function closingSoon(deadline: string | null, now: Date): boolean {
  if (!deadline) return false;
  const left = new Date(deadline).getTime() - now.getTime();
  return left >= -86_400_000 && left <= CLOSING_SOON_MS;
}

/**
 * A plain ordering you can explain in one sentence: jobs open to you first,
 * then today → this week → earlier, then graduate → junior → level not
 * stated, with a deadline inside a week breaking ties, then newest. Senior roles are dropped, as everywhere else.
 */
function compare(a: RankedConsultancyJob, b: RankedConsultancyJob, now: Date): number {
  return (
    Number(a.restricted) - Number(b.restricted) ||
    FRESHNESS_ORDER[freshnessGroup(a.job.published_at, now)] - FRESHNESS_ORDER[freshnessGroup(b.job.published_at, now)] ||
    a.tier - b.tier ||
    Number(b.closingSoon) - Number(a.closingSoon) ||
    new Date(b.job.published_at ?? 0).getTime() - new Date(a.job.published_at ?? 0).getTime()
  );
}

export function rankConsultancyJobs(jobs: ConsultancyJob[], now: Date = new Date()): RankedConsultancyJob[] {
  const ranked: RankedConsultancyJob[] = [];
  for (const job of jobs) {
    const tier = tierOf(job);
    if (tier === 3) continue;
    ranked.push({ job, tier, restricted: hasDefaultRestriction(job), closingSoon: closingSoon(job.application_deadline, now) });
  }
  return ranked.sort((a, b) => compare(a, b, now));
}

/**
 * One row per consultancy. Firms are ordered by their best job, then by how
 * many jobs are open to you; firms with no matching jobs still appear (their
 * open-application and programme links are the point), and firms you already
 * contacted go last.
 */
export function buildConsultancyRows(
  entries: Consultancy[],
  jobs: ConsultancyJob[],
  now: Date = new Date(),
  contactedNames: Set<string> = new Set(),
): ConsultancyRow[] {
  const byCanonical = new Map<string, ConsultancyJob[]>();
  for (const job of jobs) {
    if (!job.company_canonical) continue;
    const list = byCanonical.get(job.company_canonical) ?? [];
    list.push(job);
    byCanonical.set(job.company_canonical, list);
  }

  const rows = entries.map((entry): ConsultancyRow => {
    const ranked = rankConsultancyJobs(entry.canonicals.flatMap((canonical) => byCanonical.get(canonical) ?? []), now);
    return {
      entry,
      jobs: ranked,
      best: ranked[0] ?? null,
      openCount: ranked.filter((item) => !item.restricted).length,
      contacted: contactedNames.has(entry.name.toLowerCase()),
    };
  });

  return rows.sort(
    (a, b) =>
      Number(a.contacted) - Number(b.contacted) ||
      Number(!a.best) - Number(!b.best) ||
      (a.best && b.best ? compare(a.best, b.best, now) : 0) ||
      b.openCount - a.openCount ||
      a.entry.name.localeCompare(b.entry.name),
  );
}
