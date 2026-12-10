/**
 * The owner's order for job lists (Today, and Explore before its own tie-breaks):
 * 1. jobs that say no sponsorship go last;
 * 1b. top picks (sponsors visa, graduate programme, target company, top employer) come first,
 *     Nordic ones before abroad, stronger before weaker;
 * 2. experience tier (no experience, 0-2 years, doesn't say);
 * 3. country: Sweden, Denmark, Norway, Finland, abroad;
 * 4. visa tier: Sponsors, Likely, Unknown.
 * Returns 0 when these agree, so callers add their own tie-break (newest, fit).
 */
import { experienceTierFromRow } from "@/lib/experienceTier";
import { countryRank } from "@/lib/jobCountry";
import { topPick } from "@/lib/topPick";
import { jobVisa, visaRank } from "@/lib/visaTier";

export function compareForOwner(a: object, b: object): number {
  const visaA = jobVisa(a).tier;
  const visaB = jobVisa(b).tier;
  const noDiff = Number(visaA === "no") - Number(visaB === "no");
  if (noDiff) return noDiff;
  const pickA = topPick(a);
  const pickB = topPick(b);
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
  return visaRank(visaA) - visaRank(visaB);
}

/** The strongest picks among `jobs`, best first, at most two per company, skipping roles you already applied to. */
export function selectTopPicks<T extends { id: number; company_canonical?: string | null; employer_name?: string | null }>(jobs: T[], options: { limit: number; exclude?: Set<number> }): T[] {
  const perCompany = new Map<string, number>();
  const picked: T[] = [];
  for (const job of jobs.filter((row) => !options.exclude?.has(row.id) && topPick(row)).sort(compareForOwner)) {
    const company = String(job.company_canonical || job.employer_name || job.id).toLowerCase();
    const count = perCompany.get(company) ?? 0;
    if (count >= 2) continue;
    perCompany.set(company, count + 1);
    picked.push(job);
    if (picked.length >= options.limit) break;
  }
  return picked;
}
