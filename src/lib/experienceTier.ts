/**
 * How junior-friendly a role is, from the pipeline's grading.
 * 0 = no experience / graduate / trainee (top priority), 1 = junior or 1-2 years,
 * 2 = doesn't say, 3 = senior, mid-level or 3+ years (hidden by default).
 */
export type ExperienceTier = 0 | 1 | 2 | 3;

export type ExperienceFields = {
  headline?: string | null;
  career_stage?: string | null;
  years_required_min?: number | null;
  is_grad_program?: boolean | null;
};

const SENIOR_TITLE = /\b(senior|sr\.?|lead|principal|staff|architect|head of|manager|erfaren|erfarna)\b/i;

export function experienceTier(job: ExperienceFields): ExperienceTier {
  const years = typeof job.years_required_min === "number" ? job.years_required_min : null;
  const stage = String(job.career_stage ?? "unknown").toLowerCase();
  if ((years !== null && years >= 3) || stage === "senior" || stage === "mid") return 3;
  if (job.headline && SENIOR_TITLE.test(job.headline)) return 3;
  if (years === 0 || stage === "graduate" || stage === "trainee" || job.is_grad_program) return 0;
  if (stage === "junior" || (years !== null && years <= 2)) return 1;
  return 2;
}

export function experienceLabel(tier: ExperienceTier): string | null {
  if (tier === 0) return "No experience";
  if (tier === 1) return "0–2 yrs";
  return null;
}

export function compareByExperience(a: ExperienceFields, b: ExperienceFields): number {
  return experienceTier(a) - experienceTier(b);
}

function yearsOrNull(value: unknown): number | null {
  // Number(null) and Number("") are 0: a missing requirement must stay unknown, not "no experience".
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Tier for an untyped database row (Explore's select builds rows from a string column list). */
export function experienceTierFromRow(row: object): ExperienceTier {
  const job = row as { headline?: unknown; career_stage?: unknown; years_required_min?: unknown; is_grad_program?: unknown };
  return experienceTier({
    headline: typeof job.headline === "string" ? job.headline : null,
    career_stage: typeof job.career_stage === "string" ? job.career_stage : null,
    years_required_min: yearsOrNull(job.years_required_min),
    is_grad_program: job.is_grad_program === true || job.is_grad_program === "true",
  });
}

/** Internships the pipeline tagged "intern:check": open to some graduates, so read the ad first. */
export function eligibilityNote(row: object): string | null {
  const codes = (row as { reason_codes?: unknown }).reason_codes;
  return Array.isArray(codes) && codes.includes("intern:check") ? "Check eligibility" : null;
}

export function joinLabels(...labels: (string | null | undefined)[]): string | null {
  const parts = labels.filter((label): label is string => !!label);
  return parts.length ? parts.join(" · ") : null;
}
