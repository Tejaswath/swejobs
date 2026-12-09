/**
 * The owner's order for job lists (Today, and Explore before its own tie-breaks):
 * 1. jobs that say no sponsorship go last;
 * 2. experience tier (no experience, 0-2 years, doesn't say);
 * 3. country: Sweden, Denmark, Norway, Finland, abroad;
 * 4. visa tier: Sponsors, Likely, Unknown.
 * Returns 0 when these agree, so callers add their own tie-break (newest, fit).
 */
import { experienceTierFromRow } from "@/lib/experienceTier";
import { countryRank } from "@/lib/jobCountry";
import { jobVisa, visaRank } from "@/lib/visaTier";

export function compareForOwner(a: object, b: object): number {
  const visaA = jobVisa(a).tier;
  const visaB = jobVisa(b).tier;
  const noDiff = Number(visaA === "no") - Number(visaB === "no");
  if (noDiff) return noDiff;
  const tierDiff = experienceTierFromRow(a) - experienceTierFromRow(b);
  if (tierDiff) return tierDiff;
  const countryDiff = countryRank(a) - countryRank(b);
  if (countryDiff) return countryDiff;
  return visaRank(visaA) - visaRank(visaB);
}
