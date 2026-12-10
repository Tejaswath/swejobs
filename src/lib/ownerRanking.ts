/**
 * The owner's order for job lists (Today, and Explore before its own tie-breaks):
 * 1. jobs that say no sponsorship go last;
 * 1b. top picks (sponsors visa, graduate programme, target company, top employer) come first,
 *     Nordic ones before abroad, stronger before weaker;
 * 2. experience tier (no experience, 0-2 years, doesn't say);
 * 3. country: Sweden, Denmark, Norway, Finland, abroad;
 * 4. visa tier: Sponsors, Likely, Unknown;
 * 5. with a taste: the kind of role you want or keep liking first.
 * A kind of role you keep hiding goes after everything except "no sponsorship".
 * Returns 0 when these agree, so callers add their own tie-break (newest, fit).
 */
import { isFlagged } from "@/lib/jobFlags";
import { experienceTierFromRow } from "@/lib/experienceTier";
import { countryRank } from "@/lib/jobCountry";
import { tasteMatch, type Taste } from "@/lib/taste";
import { topPick } from "@/lib/topPick";
import { jobVisa, visaRank } from "@/lib/visaTier";

export function compareForOwner(a: object, b: object, taste?: Taste | null): number {
  const visaA = jobVisa(a).tier;
  const visaB = jobVisa(b).tier;
  const noDiff = Number(visaA === "no") - Number(visaB === "no");
  if (noDiff) return noDiff;
  const matchA = tasteMatch(a as Parameters<typeof tasteMatch>[0], taste);
  const matchB = tasteMatch(b as Parameters<typeof tasteMatch>[0], taste);
  const dislikeDiff = Number(matchA.disliked) - Number(matchB.disliked);
  if (dislikeDiff) return dislikeDiff;
  const pickA = topPick(a, taste);
  const pickB = topPick(b, taste);
  if (!!pickA !== !!pickB) return pickA ? -1 : 1;
  if (pickA && pickB) {
    const pickCountry = countryRank(a) - countryRank(b);
    if (pickCountry) return pickCountry;
    const strength = pickB.score - pickA.score;
    if (strength) return strength;
  }
  const tierDiff = experienceTierFromRow(a) - experienceTierFromRow(b);
  if (tierDiff) return tierDiff;
  const countryDiff = countryRank(a) - countryRank(b);
  if (countryDiff) return countryDiff;
  const visaDiff = visaRank(visaA) - visaRank(visaB);
  if (visaDiff) return visaDiff;
  return Number(!!matchB.reason) - Number(!!matchA.reason);
}

/** The strongest picks among `jobs`, best first, at most two per company, skipping roles you already applied to
 * and roles flagged "check: may need Swedish / clearance". */
export function selectTopPicks<
  T extends { id: number; company_canonical?: string | null; employer_name?: string | null; reason_codes?: readonly string[] | null },
>(
  jobs: T[],
  options: { limit: number; exclude?: Set<number>; taste?: Taste | null },
): T[] {
  const perCompany = new Map<string, number>();
  const picked: T[] = [];
  const taste = options.taste ?? null;
  const candidates = jobs.filter((row) => !options.exclude?.has(row.id) && !isFlagged(row.reason_codes) && topPick(row, taste));
  for (const job of candidates.sort((a, b) => compareForOwner(a, b, taste))) {
    const company = String(job.company_canonical || job.employer_name || job.id).toLowerCase();
    const count = perCompany.get(company) ?? 0;
    if (count >= 2) continue;
    perCompany.set(company, count + 1);
    picked.push(job);
    if (picked.length >= options.limit) break;
  }
  return picked;
}
