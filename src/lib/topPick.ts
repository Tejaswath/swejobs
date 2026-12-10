/**
 * Top picks: the roles worth applying to first. A pick never rules out sponsorship, isn't senior,
 * and has a strong signal: the ad offers visa support, it's a graduate programme, it's one of the
 * owner's target companies, a top-tier employer hiring juniors, or (given a taste) the kind of role
 * the owner wants or keeps liking. A kind of role the owner keeps hiding is never a pick.
 */
import { experienceTierFromRow } from "@/lib/experienceTier";
import { targetCompanyFor } from "@/lib/targetCompanies";
import { tasteMatch, type Taste } from "@/lib/taste";
import { jobVisa } from "@/lib/visaTier";

export type PickReasonKey = "sponsor" | "grad" | "target" | "top_company" | "taste";
export type PickReason = { key: PickReasonKey; label: string };
export type TopPick = { score: number; reasons: PickReason[] };

const WEIGHT: Record<PickReasonKey, number> = { sponsor: 3, grad: 2, target: 2, top_company: 1, taste: 2 };
const LABEL: Record<Exclude<PickReasonKey, "taste">, string> = {
  sponsor: "Sponsors visa",
  grad: "Graduate programme",
  target: "Target company",
  top_company: "Top employer",
};
const TASTE_LABEL = { liked: "Similar to roles you liked", interest: "Your kind of role" } as const;

type PickRow = {
  reason_codes?: unknown;
  is_grad_program?: unknown;
  company_tier?: unknown;
  consultancy_flag?: unknown;
  company_canonical?: unknown;
  employer_name?: unknown;
};

export function topPick(row: object, taste?: Taste | null): TopPick | null {
  const job = row as PickRow;
  const visa = jobVisa(job);
  if (visa.tier === "no") return null;
  const tier = experienceTierFromRow(row);
  if (tier === 3) return null;
  const match = tasteMatch(row as Parameters<typeof tasteMatch>[0], taste);
  if (match.disliked) return null;

  const reasons: PickReason[] = [];
  if (visa.tier === "sponsor") reasons.push({ key: "sponsor", label: LABEL.sponsor });
  if (job.is_grad_program === true) reasons.push({ key: "grad", label: LABEL.grad });
  if (targetCompanyFor(job)) reasons.push({ key: "target", label: LABEL.target });
  else if (String(job.company_tier ?? "") === "A" && job.consultancy_flag !== true) reasons.push({ key: "top_company", label: LABEL.top_company });
  if (match.reason) reasons.push({ key: "taste", label: TASTE_LABEL[match.reason] });
  if (reasons.length === 0) return null;

  const juniorBonus = tier <= 1 ? 1 : 0;
  const score = reasons.reduce((sum, reason) => sum + WEIGHT[reason.key], 0) + juniorBonus;
  if (score < 2) return null;
  return { score, reasons };
}

/** Sort helper: picks first, stronger before weaker; 0 when equal so callers add tie-breaks. */
export function compareTopPicks(a: object, b: object, taste?: Taste | null): number {
  return (topPick(b, taste)?.score ?? 0) - (topPick(a, taste)?.score ?? 0);
}
