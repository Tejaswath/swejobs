/**
 * Compare job places that every source writes in its own way: "Stockholm, SE", "Stockholm HQ" and
 * "Stockholm" are one city. Keep in step with pipeline/places.py: both are tested with
 * tests/fixtures/same_place.json.
 */

// Parts of a location that say nothing about the city.
const NOT_A_CITY = new Set([
  ...(
    "se dk no fi uk gb de us eu " +
    "sweden sverige denmark danmark norway norge finland suomi germany deutschland france spain italy poland " +
    "portugal netherlands nederland belgium switzerland austria ireland england scotland greece hungary romania " +
    "croatia serbia israel india " +
    "europe emea nordics nordic scandinavia worldwide global anywhere " +
    "remote hybrid onsite distributed flexible"
  ).split(" "),
  "united kingdom", "united states", "saudi arabia", "hela sverige", "on site", "remote job", "remote ireland",
  "location negotiable", "multiple locations", "anywhere in france",
]);

const SAME_CITY: Record<string, string> = {
  gothenburg: "goteborg",
  kobenhavn: "copenhagen",
  helsingfors: "helsinki",
  esbo: "espoo",
  munchen: "munich",
};

/** The places a location names, main city first: "Sweden - Lund" -> ["lund"], "Remote" -> []. */
export function placesIn(text: string | null | undefined): string[] {
  const folded = String(text ?? "")
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/æ/g, "ae")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
  const places: string[] = [];
  for (const part of folded.split(/[,;:/|()]|\s[-–]\s/)) {
    const words = part.replace(/[^a-z0-9]+/g, " ").trim();
    const name = words.replace(/ (hq|office|headquarters)$/, "");
    if (!name || /^\d/.test(name) || NOT_A_CITY.has(name)) continue;
    const place = SAME_CITY[name] ?? name;
    if (!places.includes(place)) places.push(place);
  }
  return places;
}

/** True when one side's main city is named by the other, or when a side names no city at all. */
export function samePlace(left: string | null | undefined, right: string | null | undefined): boolean {
  const [a, b] = [placesIn(left), placesIn(right)];
  return !a.length || !b.length || b.includes(a[0]) || a.includes(b[0]);
}

interface PlacedJob {
  municipality?: string | null;
  region?: string | null;
}

/**
 * Show one job per city. Jobs with the same key (company and title) in the same place are copies: the
 * best one stays, where the first copy stood. A copy that names no city joins the first city.
 */
export function onePerPlace<T extends PlacedJob>(jobs: T[], keyOf: (job: T) => string, score: (job: T) => number): T[] {
  const placeOf = (job: T) => job.municipality || job.region;
  const entries = jobs.map((job, index) => ({ job, index, hasCity: placesIn(placeOf(job)).length > 0 }));
  const groups = new Map<string, { place: string | null | undefined; best: T; index: number }[]>();

  for (const { job, index } of [...entries.filter((entry) => entry.hasCity), ...entries.filter((entry) => !entry.hasCity)]) {
    const key = keyOf(job);
    const cities = groups.get(key) ?? [];
    groups.set(key, cities);
    const copy = cities.find((city) => samePlace(city.place, placeOf(job)));
    if (!copy) {
      cities.push({ place: placeOf(job), best: job, index });
      continue;
    }
    copy.index = Math.min(copy.index, index);
    if (score(job) > score(copy.best)) copy.best = job;
  }

  return [...groups.values()]
    .flat()
    .sort((a, b) => a.index - b.index)
    .map((city) => city.best);
}
