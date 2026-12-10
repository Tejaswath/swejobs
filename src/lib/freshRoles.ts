/**
 * Fresh startup roles from Hacker News, newest first: YC companies' "is hiring" posts and this month's
 * "Who is hiring?" thread. Both come from HN's free public search API (hn.algolia.com), straight from the
 * browser, so they cost no Supabase egress.
 */

export type FreshRole = {
  id: string;
  source: "hn" | "whoishiring";
  company: string;
  role: string;
  /** YC batch such as "S24", when the post names one. */
  batch: string | null;
  location: string | null;
  /** Where to apply: the post's link. */
  url: string | null;
  /** An address written in the post, if any: a real contact, better than a guess. */
  email: string | null;
  postedAt: number;
  discussUrl: string;
};

const API = "https://hn.algolia.com/api/v1";
const DAY = 86_400_000;
const MAX_AGE_DAYS = 30;

function capitalize(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

const TRAILING_PLACE = /\s*\(([^()]+)\)\s*$/;

/** "Zeit AI (YC S24) is hiring a product engineer (London)" → company, batch, role, place. */
export function parseHnJobTitle(title: string): { company: string; batch: string | null; role: string; location: string | null } {
  const match = title.match(/^(.+?)\s+(?:is|are)\s+hiring\b(.*)$/i);
  if (!match) return { company: title.trim(), batch: null, role: "", location: null };
  let company = match[1].trim();
  let batch: string | null = null;
  const yc = company.match(/\s*\(YC\s+([A-Za-z]+\s?\d{2,4})\)\s*$/i);
  if (yc) {
    batch = yc[1].replace(/\s+/g, "").toUpperCase();
    company = company.slice(0, yc.index).trim();
  }
  let role = match[2].trim().replace(/^(?:an?|the)\s+/i, "");
  let location: string | null = null;
  const place = role.match(TRAILING_PLACE);
  if (place) {
    location = place[1].trim();
    role = role.slice(0, place.index).trim();
  }
  return { company, batch, role: capitalize(role), location };
}

function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function toText(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

const ROLE_WORDS = /engineer|developer|scientist|designer|architect|programmer|devops|sre|\bml\b|\bai\b|full[- ]?stack|backend|frontend|founding|intern/i;
const PLACE_WORDS =
  /remote|onsite|on-site|hybrid|sweden|stockholm|gothenburg|göteborg|malm[öo]|uppsala|lund|nordic|scandinavia|europe|\beu\b|emea|london|berlin|paris|amsterdam|copenhagen|oslo|helsinki|dublin|zurich|munich|madrid|lisbon|warsaw|\buk\b|usa?\b|nyc|new york|san francisco|\bsf\b|bay area|seattle|boston|austin|toronto|canada|india|worldwide|anywhere/i;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const COUNTRIES = /germany|france|spain|portugal|netherlands|belgium|poland|denmark|norway|finland|switzerland|austria|ireland|italy|estonia|latvia|lithuania|czech/i;
const JOB_TYPE = /^(full[- ]?time|part[- ]?time|contract(or)?|freelance|permanent|internship|visa|onsite|on-site|hybrid|remote ok|salary|equity)\b|^[$€£]|\d\s?k\b|[$€£]/i;

/** "Enveritas (YC S18, non-profit)" → name and batch; links in brackets are dropped. */
function cleanCompany(raw: string): { company: string; batch: string | null } {
  const yc = raw.match(/\(\s*YC\s+([A-Z]\d{2})[^)]*\)/i);
  const company = raw
    .replace(/\([^)]*\)/g, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { company: company || raw.trim(), batch: yc ? yc[1].toUpperCase() : null };
}

/** First line of a "Who is hiring?" post: "Company | Role | Place | ...", plus its first link and email. */
export function parseWhoIsHiringComment(
  html: string,
): { company: string; batch: string | null; role: string; location: string | null; url: string | null; email: string | null } | null {
  const firstLine = toText(html.split(/<p>/i)[0] ?? "");
  const parts = firstLine.split("|").map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const { company, batch } = cleanCompany(parts[0]);
  const rest = parts.slice(1).filter((part) => !/^(https?:\/\/|www\.)/i.test(part) && !JOB_TYPE.test(part));
  const isPlace = (part: string) => (PLACE_WORDS.test(part) || COUNTRIES.test(part)) && !ROLE_WORDS.test(part);
  const location = rest.find((part) => /remote/i.test(part) && isPlace(part)) ?? rest.find(isPlace) ?? null;
  const role = rest.find((part) => part !== location && ROLE_WORDS.test(part)) ?? rest.find((part) => part !== location && !isPlace(part)) ?? "";
  const href = html.match(/href="([^"]+)"/i);
  const email = toText(html).match(EMAIL);
  return {
    company,
    batch,
    role,
    location,
    url: href ? decodeEntities(href[1]) : null,
    email: email ? email[0].replace(/\.$/, "").toLowerCase() : null,
  };
}

const NEAR = /sweden|stockholm|gothenburg|göteborg|malm[öo]|uppsala|lund|link[öo]ping|nordic|scandinavia|europe|\beu\b|emea|\bcet\b|cest|worldwide|global|anywhere/i;
const ELSEWHERE_ONLY = /\b(us|usa|u\.s\.?|united states|canada|north america|americas|latam|apac|australia|india|uk)\b/i;

/** Could you work there from Sweden: Sweden, the Nordics, Europe, or remote that isn't limited to other regions. */
export function isNearby(location: string | null): boolean {
  if (!location) return false;
  if (NEAR.test(location)) return true;
  return /remote/i.test(location) && !ELSEWHERE_ONLY.test(location);
}

const JOB_BOARDS = /(^|\.)(ashbyhq|greenhouse|lever|workable|ycombinator|workatastartup|wellfound|angel|notion|linkedin|google|forms|typeform|breezy|recruitee|teamtailor|personio|smartrecruiters|rippling|bamboohr|jobvite|github)\./i;

/** The company's own site from a careers link, or "" when the link is a job board. */
export function companySiteFromUrl(url: string | null): string {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    if (JOB_BOARDS.test(`${parsed.hostname}.`)) return "";
    return `${parsed.protocol}//${parsed.hostname.replace(/^(www|jobs|careers)\./, "")}`;
  } catch {
    return "";
  }
}

const key = (role: FreshRole) => `${role.company.toLowerCase()}|${role.role.toLowerCase()}`;

const SENIOR_WORDS = /\b(senior|sr\.?|staff|principal|lead|head of|director|vp|vice president)\b/i;
const JUNIOR_WORDS = /\b(junior|jr\.?|graduate|new grad|entry[- ]level|intern(ship)?|early[- ]career|associate)\b/i;
const YEARS = /(\d{1,2})\s*\+?\s*(?:yrs?|years?)\b/gi;

/** Posts for senior people only: a senior title without a junior one, or asking for 5+ years. */
export function isSeniorOnly(text: string): boolean {
  if (JUNIOR_WORDS.test(text)) return false;
  if (SENIOR_WORDS.test(text)) return true;
  for (const match of text.matchAll(YEARS)) {
    if (Number(match[1]) >= 5) return true;
  }
  return false;
}

const WEB_ADDRESS = /^(?:https?:\/\/|www\.)\S+$|^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/\S*)?$/i;
const SALES = /\b(sales|account executive|account manager|sdr|bdr|business development|closer|setter|commission|pre-?sales)\b/i;

/** A role you'd build in. A company post with no role named ("X is hiring") stays; junk and sales go. */
export function isBuildingRole(role: string): boolean {
  const text = role.trim();
  if (!text) return true;
  if (WEB_ADDRESS.test(text) || SALES.test(text)) return false;
  return ROLE_WORDS.test(text);
}

/** Newest first, last 30 days, one per company and role, minus companies you already reached, senior-only posts and junk. */
export function mergeFreshRoles(roles: FreshRole[], options: { now: number; exclude?: Set<string> }): FreshRole[] {
  const cutoff = options.now - MAX_AGE_DAYS * DAY;
  const seen = new Set<string>();
  return [...roles]
    .filter((role) => role.postedAt >= cutoff && role.company && !options.exclude?.has(role.company.toLowerCase()))
    .filter((role) => isBuildingRole(role.role) && !isSeniorOnly(role.role))
    .sort((a, b) => b.postedAt - a.postedAt)
    .filter((role) => {
      const id = key(role);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
}

type Hit = { objectID: string; title?: string; url?: string | null; created_at_i?: number; comment_text?: string; parent_id?: number };

async function hits(fetchImpl: typeof fetch, path: string): Promise<Hit[]> {
  const response = await fetchImpl(`${API}/${path}`);
  if (!response.ok) throw new Error(`HN search failed (${response.status})`);
  const body = (await response.json()) as { hits?: Hit[] };
  return body.hits ?? [];
}

const discuss = (id: string) => `https://news.ycombinator.com/item?id=${id}`;

async function jobPosts(fetchImpl: typeof fetch, now: number): Promise<FreshRole[]> {
  const since = Math.floor((now - MAX_AGE_DAYS * DAY) / 1000);
  const posts = await hits(fetchImpl, `search_by_date?tags=job&numericFilters=created_at_i>${since}&hitsPerPage=200`);
  return posts
    .filter((post) => post.title && post.created_at_i)
    .map((post) => {
      const parsed = parseHnJobTitle(post.title!);
      return {
        id: `hn-${post.objectID}`,
        source: "hn" as const,
        ...parsed,
        url: post.url || null,
        email: null,
        postedAt: post.created_at_i! * 1000,
        discussUrl: discuss(post.objectID),
      };
    });
}

async function whoIsHiring(fetchImpl: typeof fetch): Promise<FreshRole[]> {
  const stories = await hits(fetchImpl, "search_by_date?tags=story,author_whoishiring&hitsPerPage=5");
  const thread = stories.find((story) => /^Ask HN: Who is hiring\?/i.test(story.title ?? ""));
  if (!thread) return [];
  const comments = await hits(fetchImpl, `search?tags=comment,story_${thread.objectID}&hitsPerPage=1000`);
  const roles: FreshRole[] = [];
  for (const comment of comments) {
    if (String(comment.parent_id) !== thread.objectID || !comment.comment_text || !comment.created_at_i) continue;
    const parsed = parseWhoIsHiringComment(comment.comment_text);
    if (!parsed) continue;
    roles.push({ id: `wih-${comment.objectID}`, source: "whoishiring", ...parsed, postedAt: comment.created_at_i * 1000, discussUrl: discuss(comment.objectID) });
  }
  return roles;
}

/** Both sources; one failing doesn't hide the other. */
export async function fetchFreshRoles(fetchImpl: typeof fetch = fetch, now: number = Date.now()): Promise<FreshRole[]> {
  const results = await Promise.allSettled([jobPosts(fetchImpl, now), whoIsHiring(fetchImpl)]);
  const roles = results.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
  if (roles.length === 0 && results.every((result) => result.status === "rejected")) {
    throw (results[0] as PromiseRejectedResult).reason;
  }
  return mergeFreshRoles(roles, { now });
}
