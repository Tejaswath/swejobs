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
