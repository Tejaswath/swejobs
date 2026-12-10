/**
 * Which country a job is in, from the pipeline's `country:<code>` reason code.
 * Jobs without one predate the code and come from Swedish sources, so they count as Sweden.
 * Order is the owner's priority: Sweden, Denmark, Norway, Finland, then abroad.
 */
import type { KV } from "@/lib/exploreViewState";

export type CountryCode = "SE" | "DK" | "NO" | "FI" | "XX";

export const COUNTRIES: { code: CountryCode; label: string }[] = [
  { code: "SE", label: "Sweden" },
  { code: "DK", label: "Denmark" },
  { code: "NO", label: "Norway" },
  { code: "FI", label: "Finland" },
  { code: "XX", label: "Abroad" },
];

export const DEFAULT_COUNTRIES: CountryCode[] = ["SE", "DK", "NO", "FI"];

const RANK: Record<CountryCode, number> = { SE: 0, DK: 1, NO: 2, FI: 3, XX: 4 };
const CODES = new Set<string>(Object.keys(RANK));
const STORAGE_KEY = "swejobs.explore.countries.v1";

export function jobCountry(row: object): CountryCode {
  const codes = (row as { reason_codes?: unknown }).reason_codes;
  if (Array.isArray(codes)) {
    for (const value of codes) {
      const match = /^country:([A-Z]{2})$/.exec(String(value));
      if (match && CODES.has(match[1])) return match[1] as CountryCode;
    }
  }
  return "SE";
}

export function countryRank(row: object): number {
  return RANK[jobCountry(row)];
}

export function loadCountries(storage: KV): CountryCode[] {
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? "null") as unknown;
    if (Array.isArray(parsed)) {
      const valid = parsed.filter((value): value is CountryCode => typeof value === "string" && CODES.has(value));
      if (valid.length) return COUNTRIES.map((country) => country.code).filter((code) => valid.includes(code));
    }
  } catch {
    // fall through to the default
  }
  return [...DEFAULT_COUNTRIES];
}

export function saveCountries(storage: KV, countries: CountryCode[]): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(countries));
}

/** Toggle one country; the selection never becomes empty. */
export function toggleCountry(selected: CountryCode[], code: CountryCode): CountryCode[] {
  const next = selected.includes(code) ? selected.filter((value) => value !== code) : [...selected, code];
  if (!next.length) return selected;
  return COUNTRIES.map((country) => country.code).filter((value) => next.includes(value));
}

/** "Sweden + 3" for the Where menu: the first country picked, then how many more; "Everywhere" for all of them. */
export function whereLabel(selected: CountryCode[]): string {
  const picked = COUNTRIES.filter((country) => selected.includes(country.code));
  if (picked.length === COUNTRIES.length) return "Everywhere";
  if (!picked.length) return COUNTRIES[0].label;
  return picked.length === 1 ? picked[0].label : `${picked[0].label} + ${picked.length - 1}`;
}
