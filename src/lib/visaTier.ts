/**
 * Will this employer do its part of a work permit? A badge for job cards and the job page.
 *
 * - Sponsors: the ad offers visa or work-permit support, or the company is on the official
 *   register for the job's country (Denmark's SIRI fast-track list, Finland's Migri certified
 *   employers; see src/data/visaRegisters.json and scripts/refresh_visa_registers.py).
 * - Likely: a labelled guess. The ad mentions relocation help, or it is in English with no
 *   Swedish requirement. Sweden has no register, so this is the most a Swedish job can get
 *   without the ad saying so.
 * - No: the ad says no sponsorship or the right to work is required, or it needs citizenship or
 *   a security clearance. It beats every other signal.
 * - Unknown: nothing to go on; no badge.
 */
import registers from "@/data/visaRegisters.json";
import { normalizeCompanyKey } from "@/lib/companyRegistry";
import { jobCountry, type CountryCode } from "@/lib/jobCountry";
import { targetCompanyFor } from "@/lib/targetCompanies";

export type VisaTier = "sponsor" | "likely" | "unknown" | "no";

export type JobVisa = { tier: VisaTier; label: string | null; reason: string | null; sourceUrl?: string };

const REGISTER_NAMES: Partial<Record<string, string>> = {
  DK: "Denmark's fast-track register (SIRI)",
  FI: "Finland's certified employers (Migri)",
};

type RegisterFile = {
  sources: Record<string, { url: string }>;
  matches: { company: string; country: string; register_name: string }[];
};

const DATA = registers as RegisterFile;
const ON_REGISTER = new Map<string, { registerName: string; url: string }>();
for (const match of DATA.matches) {
  // Our CountryCode only separates the Nordics, so only the Danish and Finnish lists apply for now.
  if (!REGISTER_NAMES[match.country]) continue;
  ON_REGISTER.set(`${match.country}:${match.company}`, {
    registerName: match.register_name,
    url: DATA.sources[match.country]?.url ?? "",
  });
}

const RANK: Record<VisaTier, number> = { sponsor: 0, likely: 1, unknown: 2, no: 3 };

export function visaRank(tier: VisaTier): number {
  return RANK[tier];
}

type VisaRow = {
  reason_codes?: unknown;
  lang?: unknown;
  swedish_required?: unknown;
  citizenship_required?: unknown;
  security_clearance_required?: unknown;
  company_canonical?: unknown;
  employer_name?: unknown;
};

function registerEntry(row: VisaRow, country: CountryCode) {
  const keys = new Set<string>();
  const canonical = normalizeCompanyKey(String(row.company_canonical || row.employer_name || ""));
  if (canonical) keys.add(canonical);
  const target = targetCompanyFor(row);
  if (target) keys.add(target.key);
  for (const key of keys) {
    const entry = ON_REGISTER.get(`${country}:${key}`);
    if (entry) return entry;
  }
  return null;
}

export function jobVisa(row: VisaRow): JobVisa {
  const codes = Array.isArray(row.reason_codes) ? row.reason_codes.map(String) : [];
  if (codes.includes("visa:no")) {
    return { tier: "no", label: "No sponsorship", reason: "The ad says it can't sponsor a permit, or that you must already have the right to work." };
  }
  if (row.citizenship_required === true || row.security_clearance_required === true) {
    return { tier: "no", label: "No sponsorship", reason: "The ad needs citizenship or a security clearance." };
  }
  if (codes.includes("visa:sponsor")) {
    return { tier: "sponsor", label: "Sponsors", reason: "The ad offers visa or work-permit support." };
  }
  const country = jobCountry(row);
  const entry = registerEntry(row, country);
  if (entry) {
    return {
      tier: "sponsor",
      label: "Sponsors",
      reason: `Listed as "${entry.registerName}" on ${REGISTER_NAMES[country]}.`,
      sourceUrl: entry.url,
    };
  }
  if (codes.includes("visa:relocation")) {
    return { tier: "likely", label: "Likely sponsors", reason: "A guess: the ad offers relocation help." };
  }
  if (row.lang === "en" && row.swedish_required !== true) {
    // Most ads in the list are in English, so this one ranks but shows no badge: a badge on nearly every card says nothing.
    return { tier: "likely", label: null, reason: "A guess: the ad is in English and doesn't ask for Swedish." };
  }
  return { tier: "unknown", label: null, reason: null };
}
