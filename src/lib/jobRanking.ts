import { languageLabel } from "@/lib/coreLanguages";
import { effectiveCareerStage, numberValue, type EligibilityJob } from "@/lib/jobEligibility";

const SENIOR_TITLE = /\b(senior|sr\.?|lead|principal|staff|architect|head of|director|expert|experienced|erfaren|erfarna|flerårig)\b/i;
const SENIOR_STAGES = new Set(["senior", "lead", "staff", "principal"]);

export type RankingJob = EligibilityJob & {
  id?: unknown;
  company_tier?: unknown;
  source_kind?: unknown;
  is_direct_company_source?: unknown;
  published_at?: unknown;
  application_deadline?: unknown;
  role_family?: unknown;
};

export type RankingContext = {
  atsMatch?: number | null;
  watched?: boolean;
  qualityBand?: string | null;
  feedbackDelta?: number;
  profileLocationBoost?: number;
  profileHeadlineBoost?: number;
  /** The job's core languages, when the CV has none of them (see coreLanguages.ts). */
  missingLanguages?: readonly string[];
  now?: Date;
};

export type SuitabilityResult = {
  score: number;
  label: "Strong" | "Possible" | "Stretch";
  reasons: string[];
};

const GENERIC_SUITABILITY_REASONS = new Set(["Relevant software role"]);

/** First user-facing reason that adds decision value beyond the generic role-family label. */
export function primarySuitabilityReason(result: SuitabilityResult): string | null {
  return result.reasons.find((reason) => !GENERIC_SUITABILITY_REASONS.has(reason)) ?? null;
}

function freshnessScore(value: unknown, now: Date): number {
  const timestamp = Date.parse(String(value || ""));
  if (!Number.isFinite(timestamp)) return 0;
  const days = Math.max(0, (now.getTime() - timestamp) / 86_400_000);
  if (days <= 3) return 10;
  if (days <= 7) return 7;
  if (days <= 14) return 4;
  return 0;
}

/** Long-open postings with no deadline (typical of ATS boards) sink instead of topping Recommended forever. */
export function agePenalty(publishedAt: unknown, deadline: unknown, now: Date): number {
  if (deadline) return 0;
  const timestamp = Date.parse(String(publishedAt || ""));
  if (!Number.isFinite(timestamp)) return 0;
  const days = (now.getTime() - timestamp) / 86_400_000;
  if (days > 60) return -12;
  if (days > 30) return -6;
  return 0;
}

function deadlineScore(value: unknown, now: Date): number {
  const timestamp = Date.parse(String(value || ""));
  if (!Number.isFinite(timestamp)) return 0;
  const days = (timestamp - now.getTime()) / 86_400_000;
  if (days < 0) return -10;
  if (days <= 3) return 6;
  if (days <= 7) return 4;
  if (days <= 14) return 2;
  return 0;
}

export function suitabilityScore(job: RankingJob, context: RankingContext = {}): SuitabilityResult {
  const reasons: string[] = [];
  let score = 0;

  if (job.is_target_role === true) {
    score += 18;
    reasons.push("Relevant software role");
  }
  const roleConfidence = Math.max(0, Math.min(1, numberValue(job.role_family_confidence, 0)));
  score += Math.round(roleConfidence * 8);
  if (roleConfidence >= 0.9) reasons.push("Title matches your target roles");

  const stage = effectiveCareerStage(job.career_stage, job.career_stage_confidence);
  if (stage === "graduate" || stage === "trainee" || stage === "junior") {
    score += 28;
    reasons.push("Early-career fit");
  } else if (stage === "unknown") {
    score += 12;
  } else if (stage === "mid") {
    score -= 12;
    reasons.push("May require more experience");
  }

  if (context.atsMatch !== null && context.atsMatch !== undefined) {
    const match = Math.max(0, Math.min(100, numberValue(context.atsMatch)));
    score += Math.round(match * 0.45);
    if (match >= 60) reasons.push(`Strong resume match (${match}%)`);
    else if (match >= 35) reasons.push(`Useful resume match (${match}%)`);
  }

  const quality = String(context.qualityBand || "").toLowerCase();
  const direct = job.is_direct_company_source === true || String(job.source_kind || "") === "direct_company_ats";
  if (direct) {
    score += 10;
    reasons.push("Direct company application");
  }
  if (quality === "trusted") score += 6;
  else if (quality === "verified") score += 4;
  else if (["jobtech", "public_board"].includes(String(job.source_kind || ""))) score += 1;

  const fresh = freshnessScore(job.published_at, context.now ?? new Date());
  score += fresh;
  if (fresh >= 7) reasons.push("Recently posted");
  const deadline = deadlineScore(job.application_deadline, context.now ?? new Date());
  score += deadline;
  if (deadline >= 4) reasons.push("Deadline approaching");
  score += agePenalty(job.published_at, job.application_deadline, context.now ?? new Date());

  if (context.watched) {
    score += 8;
    reasons.push("Company you follow");
  }
  if (numberValue(context.profileLocationBoost) > 0) {
    score += numberValue(context.profileLocationBoost);
    reasons.push("Matches your location preference");
  }
  if (numberValue(context.profileHeadlineBoost) > 0) {
    score += numberValue(context.profileHeadlineBoost);
    reasons.push("Matches your profile focus");
  }
  const tier = String(job.company_tier || "").toUpperCase();
  if (tier === "A") score += 4;
  else if (tier === "B") score += 2;

  score += Math.max(-15, Math.min(15, numberValue(context.feedbackDelta)));

  // Hard requirements the ad states. A keyword-rich ad that asks for five years, a senior person or
  // fluent Swedish is not a strong fit for an early-career candidate, however well the CV matches.
  const blockers: string[] = [];
  let ceiling: SuitabilityResult["label"] = "Strong";
  const yearsValue = job.years_required_min;
  const years = yearsValue === null || yearsValue === undefined || yearsValue === "" ? null : numberValue(yearsValue, -1);
  if (years !== null && years >= 3) {
    score -= years >= 5 ? 35 : 25;
    blockers.push(`Asks for ${years}+ years of experience`);
    ceiling = "Stretch";
  } else if (years !== null && years >= 0 && years <= 2) {
    score += 6;
    reasons.push(years === 0 ? "No experience required" : `Asks for ${years} year${years === 1 ? "" : "s"} or less`);
  }
  if (SENIOR_STAGES.has(stage) || SENIOR_TITLE.test(String(job.headline ?? ""))) {
    score -= 35;
    blockers.push("Senior role");
    ceiling = "Stretch";
  }
  if (job.citizenship_required === true || job.security_clearance_required === true) {
    score -= 40;
    blockers.push(job.citizenship_required === true ? "Citizenship required" : "Security clearance required");
    ceiling = "Stretch";
  }
  if (job.swedish_required === true) {
    score -= 20;
    blockers.push("Swedish required");
    if (ceiling === "Strong") ceiling = "Possible";
  }

  const missingLanguages = context.missingLanguages ?? [];
  if (missingLanguages.length > 0) {
    const names = missingLanguages.map(languageLabel);
    const title = ` ${String(job.headline ?? "").toLowerCase().replace(/[,/()|:-]/g, " ")} `;
    // "C++ Developer" is a C++ job; an ad that only mentions C# somewhere may still be worth a look.
    const inTitle = missingLanguages.some((language) => title.includes(` ${language} `));
    score -= inTitle ? 30 : 12;
    blockers.push(`Needs ${names.slice(0, 2).join(" or ")}, not on your CV`);
    if (inTitle) ceiling = "Stretch";
    else if (ceiling === "Strong") ceiling = "Possible";
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  let label: SuitabilityResult["label"] = score >= 78 ? "Strong" : score >= 55 ? "Possible" : "Stretch";
  const rank = { Stretch: 0, Possible: 1, Strong: 2 } as const;
  if (rank[label] > rank[ceiling]) label = ceiling;
  return { score, label, reasons: [...blockers, ...reasons].slice(0, 3) };
}
