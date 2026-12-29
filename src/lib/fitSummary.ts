import type { SuitabilityResult } from "@/lib/jobRanking";

export type FitSummary = {
  label: "Good fit" | "Possible fit" | "Stretch";
  tone: "good" | "maybe" | "stretch";
  reasons: string[];
  missing: string[];
};

const VERDICT: Record<SuitabilityResult["label"], Pick<FitSummary, "label" | "tone">> = {
  Strong: { label: "Good fit", tone: "good" },
  Possible: { label: "Possible fit", tone: "maybe" },
  Stretch: { label: "Stretch", tone: "stretch" },
};

// Ranking reasons that say something about you and the role. Freshness, deadlines and the source aren't fit.
const REASON_TEXT: Record<string, string> = {
  "Title matches your target roles": "title matches",
  "Early-career fit": "early-career",
  "Company you follow": "a company you follow",
  "Matches your location preference": "your location",
  "Matches your profile focus": "your focus",
};
const CAVEATS: Record<string, string> = { "May require more experience": "may need more experience" };

// What stands in the way, said first and in the ranking's own words.
const BLOCKER = /^(?:Asks for \d+\+|Needs |Senior role|Swedish required|Citizenship required|Security clearance required)/;
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export const MISSING_SHOWN = 3;

/**
 * One verdict for a role, with its reasons: "Good fit: title matches · 3 of your skills · visa sponsor.
 * Missing: playwright, ci." Skills and gaps come from your CV; without one, the verdict rests on the rest.
 */
export function fitSummary(input: {
  suitability: SuitabilityResult | null;
  ats: { matchedKeywords: string[]; missingKeywords: string[] } | null;
  visaTier: string;
  /** The job's own skills (its stack tags). Only these count as matched or missing: words picked out of the
   * ad's prose ("Lund", "Axis", "offer") aren't skills. Leave out to count every keyword. */
  skills?: readonly string[];
}): FitSummary | null {
  const { suitability, visaTier } = input;
  if (!suitability) return null;
  const known = input.skills ? new Set(input.skills.map((skill) => skill.trim().toLowerCase())) : null;
  const keep = (keywords: string[] | undefined) => (keywords ?? []).filter((keyword) => !known || known.has(keyword.trim().toLowerCase()));
  const ats = input.ats ? { matchedKeywords: keep(input.ats.matchedKeywords), missingKeywords: keep(input.ats.missingKeywords) } : null;
  const reasons = suitability.reasons
    .map((reason) => (BLOCKER.test(reason) ? lowerFirst(reason) : REASON_TEXT[reason]))
    .filter((reason): reason is string => !!reason);
  const matched = ats?.matchedKeywords.length ?? 0;
  if (matched > 0) reasons.push(`${matched} of your skills`);
  if (visaTier === "sponsor") reasons.push("visa sponsor");
  for (const reason of suitability.reasons) if (CAVEATS[reason]) reasons.push(CAVEATS[reason]);
  return { ...VERDICT[suitability.label], reasons, missing: (ats?.missingKeywords ?? []).slice(0, MISSING_SHOWN) };
}

/** The summary as one sentence, for screen readers and tests. */
export function fitSentence(summary: FitSummary): string {
  const head = summary.reasons.length ? `${summary.label}: ${summary.reasons.join(" · ")}.` : `${summary.label}.`;
  return summary.missing.length ? `${head} Missing: ${summary.missing.join(", ")}.` : head;
}
