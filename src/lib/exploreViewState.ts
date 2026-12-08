/** Browser-local Explore state: jobs you've opened ("seen") and how you like the list set up. */
import { POSTED_WITHIN_OPTIONS, type PostedWithin } from "@/lib/jobListDisplay";

export type KV = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const SEEN_KEY = "swejobs.jobs.seen-ids";
const SEEN_LIMIT = 3000;
// v2: the default became newest first within two weeks; prefs saved under the old key are ignored once.
const PREFS_KEY = "swejobs.explore.view-prefs.v2";

export type ExploreLanguage = "all" | "en" | "sv" | "mixed";

export type ExploreViewPrefs = {
  sortBy: string;
  lens: string;
  lang: ExploreLanguage;
  remoteOnly: boolean;
  hideSwedishRequired: boolean;
  hideCitizenshipRestricted: boolean;
  hideThreePlusYears: boolean;
  hideConsultancies: boolean;
  confirmedGraduateOnly: boolean;
  postedWithin: PostedWithin;
  hideSeen: boolean;
};

export const DEFAULT_VIEW_PREFS: ExploreViewPrefs = {
  sortBy: "newest",
  lens: "broad",
  lang: "all",
  remoteOnly: false,
  hideSwedishRequired: true,
  hideCitizenshipRestricted: true,
  hideThreePlusYears: true,
  hideConsultancies: true,
  confirmedGraduateOnly: false,
  postedWithin: "14d",
  hideSeen: false,
};

const BOOLEAN_KEYS = [
  "remoteOnly",
  "hideSwedishRequired",
  "hideCitizenshipRestricted",
  "hideThreePlusYears",
  "hideConsultancies",
  "confirmedGraduateOnly",
  "hideSeen",
] as const;

const LANGUAGES: ExploreLanguage[] = ["all", "en", "sv", "mixed"];
const POSTED_IDS = POSTED_WITHIN_OPTIONS.map((option) => option.id);

function readJson(storage: KV, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readSeenList(local: KV): number[] {
  const value = readJson(local, SEEN_KEY);
  return Array.isArray(value) ? value.filter((id): id is number => typeof id === "number") : [];
}

export function loadSeen(local: KV): Set<number> {
  return new Set(readSeenList(local));
}

export function addSeen(local: KV, id: number): Set<number> {
  const list = readSeenList(local).filter((existing) => existing !== id);
  list.push(id);
  const trimmed = list.slice(-SEEN_LIMIT);
  local.setItem(SEEN_KEY, JSON.stringify(trimmed));
  return new Set(trimmed);
}

export function loadViewPrefs(local: KV, allowed: { sorts: string[]; lenses: string[] }): Partial<ExploreViewPrefs> {
  const value = readJson(local, PREFS_KEY);
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const prefs: Partial<ExploreViewPrefs> = {};
  if (typeof raw.sortBy === "string" && allowed.sorts.includes(raw.sortBy)) prefs.sortBy = raw.sortBy;
  if (typeof raw.lens === "string" && allowed.lenses.includes(raw.lens)) prefs.lens = raw.lens;
  if (typeof raw.lang === "string" && LANGUAGES.includes(raw.lang as ExploreLanguage)) prefs.lang = raw.lang as ExploreLanguage;
  if (typeof raw.postedWithin === "string" && POSTED_IDS.includes(raw.postedWithin as PostedWithin)) {
    prefs.postedWithin = raw.postedWithin as PostedWithin;
  }
  for (const key of BOOLEAN_KEYS) {
    if (typeof raw[key] === "boolean") prefs[key] = raw[key] as boolean;
  }
  return prefs;
}

export function saveViewPrefs(local: KV, prefs: ExploreViewPrefs): void {
  local.setItem(PREFS_KEY, JSON.stringify(prefs));
}

export type FilterChip = { id: keyof ExploreViewPrefs | "search"; label: string };

const LANGUAGE_LABELS: Record<ExploreLanguage, string> = {
  all: "All languages",
  en: "Language: English",
  sv: "Language: Swedish",
  mixed: "Language: English & Swedish",
};

export function activeFilterChips(prefs: ExploreViewPrefs, search: string): FilterChip[] {
  const chips: FilterChip[] = [];
  const query = search.trim();
  if (query) chips.push({ id: "search", label: `“${query}”` });
  if (prefs.lang !== DEFAULT_VIEW_PREFS.lang) chips.push({ id: "lang", label: LANGUAGE_LABELS[prefs.lang] });
  if (prefs.remoteOnly) chips.push({ id: "remoteOnly", label: "Remote only" });
  if (prefs.postedWithin !== DEFAULT_VIEW_PREFS.postedWithin) {
    chips.push({
      id: "postedWithin",
      label: POSTED_WITHIN_OPTIONS.find((option) => option.id === prefs.postedWithin)?.label ?? prefs.postedWithin,
    });
  }
  if (prefs.confirmedGraduateOnly) chips.push({ id: "confirmedGraduateOnly", label: "Confirmed programs only" });
  if (prefs.hideSeen) chips.push({ id: "hideSeen", label: "Hiding seen" });
  if (!prefs.hideThreePlusYears) chips.push({ id: "hideThreePlusYears", label: "Including 3+ years" });
  if (!prefs.hideConsultancies) chips.push({ id: "hideConsultancies", label: "Including consultancies" });
  if (!prefs.hideSwedishRequired) chips.push({ id: "hideSwedishRequired", label: "Including Swedish-required" });
  if (!prefs.hideCitizenshipRestricted) {
    chips.push({ id: "hideCitizenshipRestricted", label: "Including citizenship-restricted" });
  }
  return chips;
}
