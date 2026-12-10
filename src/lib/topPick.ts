/**
 * Top picks: the roles worth applying to first. A pick never rules out sponsorship, isn't senior,
 * and has a strong signal: the ad offers visa support, it's a graduate programme, it's one of the
 * owner's target companies, or a top-tier employer hiring juniors.
 */
import { experienceTierFromRow } from "@/lib/experienceTier";
import { targetCompanyFor } from "@/lib/targetCompanies";
import { jobVisa } from "@/lib/visaTier";

export type PickReasonKey = "sponsor" | "grad" | "target" | "top_company";
export type PickReason = { key: PickReasonKey; label: string };
export type TopPick = { score: number; reasons: PickReason[] };

const WEIGHT: Record<PickReasonKey, number> = { sponsor: 3, grad: 2, target: 2, top_company: 1 };
const LABEL: Record<PickReasonKey, string> = {
  sponsor: "Sponsors visa",
  grad: "Graduate programme",
  target: "Target company",
  top_company: "Top employer",
};

type PickRow = {
  reason_codes?: unknown;
  is_grad_program?: unknown;
  company_tier?: unknown;
  consultancy_flag?: unknown;
  company_canonical?: unknown;
  employer_name?: unknown;
};

export function topPick(row: object): TopPick | null {
  const job = row as PickRow;
  const visa = jobVisa(job);
  if (visa.tier === "no") return null;
  const tier = experienceTierFromRow(row);
  if (tier === 3) return null;

  const keys: PickReasonKey[] = [];
  if (visa.tier === "sponsor") keys.push("sponsor");
  if (job.is_grad_program === true) keys.push("grad");
  if (targetCompanyFor(job)) keys.push("target");
  else if (String(job.company_tier ?? "") === "A" && job.consultancy_flag !== true) keys.push("top_company");
  if (keys.length === 0) return null;

  const juniorBonus = tier <= 1 ? 1 : 0;
  const score = keys.reduce((sum, key) => sum + WEIGHT[key], 0) + juniorBonus;
  if (score < 2) return null;
  return { score, reasons: keys.map((key) => ({ key, label: LABEL[key] })) };
}

/** Sort helper: picks first, stronger before weaker; 0 when equal so callers add tie-breaks. */
export function compareTopPicks(a: object, b: object): number {
  return (topPick(b)?.score ?? 0) - (topPick(a)?.score ?? 0);
}
