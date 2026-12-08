/** Startup list (YC first): types and the 0–10 fit score. */

export type Founder = { name: string; title: string; linkedin_url: string | null; twitter_url: string | null };
export type YcJob = { title: string; location: string; url: string };

export type Startup = {
  id: string;
  slug: string;
  name: string;
  website: string;
  domain: string;
  one_liner: string;
  batch: string;
  batch_date: string | null;
  team_size: number | null;
  locations: string;
  regions: string[];
  tags: string[];
  industry: string;
  is_hiring: boolean;
  logo_url: string | null;
  founders: Founder[] | null;
  jobs: YcJob[] | null;
};

/** Columns the UI reads from `startups`; keep in sync with `Startup`. */
export const STARTUP_COLUMNS =
  "id, slug, name, website, domain, one_liner, batch, batch_date, team_size, locations, regions, tags, industry, is_hiring, logo_url, founders, jobs";

const ENGINEERING_TERMS = [
  "developer tools",
  "devtools",
  "infrastructure",
  "ai",
  "machine learning",
  "b2b",
  "saas",
  "engineering",
  "api",
  "open source",
  "security",
  "data",
  "robotics",
  "fintech",
];

const GOOD_REGION = /\b(europe|sweden|nordics?|scandinavia|remote|fully remote|partly remote)\b/i;
const GOOD_PLACE = /\b(sweden|stockholm|gothenburg|göteborg|malmö|europe|remote|london|berlin|copenhagen|oslo|helsinki|amsterdam)\b/i;
const US_ONLY = /\b(united states of america|america \/ canada|usa|united states)\b/i;

function wordIn(haystack: string, needle: string): boolean {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, "i").test(haystack);
}

/** +1 for Europe/Sweden/remote, −2 for US-only on-site (visa), else 0. */
export function locationFit(regions: string[], locations: string): 1 | 0 | -2 {
  if (regions.some((region) => GOOD_REGION.test(region)) || GOOD_PLACE.test(locations)) return 1;
  if (regions.some((region) => US_ONLY.test(region)) || US_ONLY.test(locations)) return -2;
  return 0;
}

function monthsBetween(from: Date, to: Date): number {
  return (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());
}

export function scoreStartup(startup: Startup, skills: string[], today: Date): number {
  const text = `${startup.tags.join(" ")} ${startup.one_liner} ${startup.industry}`.toLowerCase();
  const termHits = ENGINEERING_TERMS.filter((term) => wordIn(text, term)).length;
  const skillHits = skills.map((skill) => skill.trim().toLowerCase()).filter((skill) => skill && wordIn(text, skill)).length;
  const roleFit = Math.min(4, termHits + skillHits);

  let recency = 0;
  if (startup.batch_date) {
    const months = monthsBetween(new Date(`${startup.batch_date}T00:00:00Z`), today);
    recency = months <= 18 ? 3 : months <= 36 ? 1 : 0;
  }

  const size = startup.team_size;
  const team = size == null ? 0 : size <= 15 ? 2 : size <= 50 ? 1 : 0;

  const score = roleFit + recency + team + locationFit(startup.regions, startup.locations);
  return Math.max(0, Math.min(10, Math.round(score)));
}

const SEASON_LETTER: Record<string, string> = { winter: "W", summer: "S", fall: "F", autumn: "F", spring: "X" };

/** "Winter 2026" → "W26" (YC's own short form; Spring is "X"). Unknown formats pass through. */
export function shortBatch(batch: string): string {
  const match = batch.trim().match(/^(winter|summer|fall|autumn|spring)\s+(\d{4})$/i);
  return match ? `${SEASON_LETTER[match[1].toLowerCase()]}${match[2].slice(2)}` : batch.trim();
}
