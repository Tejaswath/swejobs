import { normalizeCompanyKey, type CompanyRegistryEntry } from "@/lib/companyRegistry";

export type CompanyListing = {
  key: string;
  name: string;
  openRoles: number;
  /** Synced straight from the company's own careers board. */
  direct: boolean;
  consultancy: boolean;
  careersUrl: string | null;
};

type JobCompanyRow = { company_canonical: string | null; employer_name: string | null };

/** The company's public careers board, from the registry or its ATS. */
export function careersUrl(entry: CompanyRegistryEntry): string | null {
  if (entry.career_page_url) return entry.career_page_url;
  const id = entry.provider_identifier;
  if (!id) return null;
  if (/^https?:\/\//.test(id)) return id;
  switch (entry.provider) {
    case "lever":
      return `https://jobs.lever.co/${id}`;
    case "greenhouse":
      return `https://job-boards.greenhouse.io/${id}`;
    case "ashby":
      return `https://jobs.ashbyhq.com/${id}`;
    case "smartrecruiters":
      return `https://jobs.smartrecruiters.com/${id}`;
    case "teamtailor":
      return `https://${id}.teamtailor.com/`;
    default:
      return null;
  }
}

const LEGAL_TAIL = /(\s*\(publ\))|(\s+(sweden|sverige|nordic|scandinavia))?\s+(ab|aktiebolag)$/i;

/** "Academic Work Sweden AB" → "Academic Work". Leaves the name alone if nothing would be left. */
export function cleanCompanyName(name: string): string {
  const original = name.trim();
  let current = original;
  for (let i = 0; i < 2; i += 1) current = current.replace(LEGAL_TAIL, "").trim();
  return !current || /^(sweden|sverige|nordic|scandinavia)$/i.test(current) ? original : current;
}

const CONSULTANCY_CATEGORIES = new Set(["consultancy", "services"]);
const CONSULTANCY_NAME = /\b(konsult\w*|consult\w*|bemanning|rekrytering|staffing|recruitment)\b/i;

export function isConsultancy(category: string | null | undefined, name: string): boolean {
  if (category) return CONSULTANCY_CATEGORIES.has(category);
  return CONSULTANCY_NAME.test(name);
}

/** Open roles per company. Canonical names win; lowercase canonicals fall back to the employer's own spelling. */
export function countByCompany(rows: JobCompanyRow[]): Map<string, { count: number; name: string }> {
  const counts = new Map<string, { count: number; name: string }>();
  for (const row of rows) {
    const raw = row.company_canonical || row.employer_name;
    const key = normalizeCompanyKey(raw);
    if (!key) continue;
    const canonical = row.company_canonical;
    const name =
      canonical && canonical !== canonical.toLowerCase() ? canonical : row.employer_name || canonical || key;
    const current = counts.get(key);
    if (current) current.count += 1;
    else counts.set(key, { count: 1, name });
  }
  return counts;
}

export function buildCompanyDirectory(
  registry: CompanyRegistryEntry[],
  counts: Map<string, { count: number; name: string }>,
): CompanyListing[] {
  const listings = new Map<string, CompanyListing>();
  for (const entry of registry) {
    const key = normalizeCompanyKey(entry.company_canonical);
    if (!key || listings.has(key)) continue;
    listings.set(key, {
      key,
      name: entry.display_name,
      openRoles: counts.get(key)?.count ?? counts.get(normalizeCompanyKey(entry.display_name))?.count ?? 0,
      direct: entry.status === "connected" && !!entry.provider,
      consultancy: isConsultancy(entry.category, entry.display_name),
      careersUrl: careersUrl(entry),
    });
  }
  for (const [key, value] of counts) {
    if (listings.has(key)) continue;
    listings.set(key, {
      key,
      name: cleanCompanyName(value.name),
      openRoles: value.count,
      direct: false,
      consultancy: isConsultancy(null, value.name),
      careersUrl: null,
    });
  }
  return [...listings.values()].sort((a, b) => b.openRoles - a.openRoles || a.name.localeCompare(b.name, "sv"));
}
