// Parses a public YC company page (https://www.ycombinator.com/companies/<slug>).
// The page embeds its data as JSON in a data-page attribute; founders and job postings live there.
// Shared by the startup-founders Edge Function and tested from src/lib/ycPage.test.ts.

export type Founder = { name: string; title: string; linkedin_url: string | null; twitter_url: string | null };
export type YcJob = { title: string; location: string; url: string };

const ENTITIES: Record<string, string> = { "&quot;": '"', "&#x27;": "'", "&#39;": "'", "&lt;": "<", "&gt;": ">", "&amp;": "&" };

function decodeEntities(value: string): string {
  return value.replace(/&(quot|#x27|#39|lt|gt|amp);/g, (match) => ENTITIES[match] ?? match);
}

function findArray(node: unknown, key: string, depth = 0): unknown[] | null {
  if (!node || typeof node !== "object" || depth > 8) return null;
  const record = node as Record<string, unknown>;
  if (Array.isArray(record[key])) return record[key] as unknown[];
  for (const value of Object.values(record)) {
    const found = findArray(value, key, depth + 1);
    if (found) return found;
  }
  return null;
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Only absolute http(s) links are kept: these values end up as hrefs in the app. */
function httpUrl(url: string): string {
  try {
    const protocol = new URL(url).protocol;
    return protocol === "http:" || protocol === "https:" ? url : "";
  } catch {
    return "";
  }
}

function absoluteUrl(url: string): string {
  if (!url) return "";
  return httpUrl(url.startsWith("/") ? `https://www.ycombinator.com${url}` : url);
}

export function parseYcCompanyPage(html: string): { founders: Founder[]; jobs: YcJob[] } {
  const match = html.match(/data-page="([^"]*)"/);
  if (!match) return { founders: [], jobs: [] };
  let data: unknown;
  try {
    data = JSON.parse(decodeEntities(match[1]));
  } catch {
    return { founders: [], jobs: [] };
  }

  const founders = (findArray(data, "founders") ?? [])
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .filter((item) => item.is_active !== false && str(item.full_name))
    .map((item) => ({
      name: str(item.full_name),
      title: str(item.title),
      linkedin_url: httpUrl(str(item.linkedin_url)) || null,
      twitter_url: httpUrl(str(item.twitter_url)) || null,
    }));

  const jobs = (findArray(data, "jobPostings") ?? findArray(data, "jobs") ?? [])
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object" && !!str(item.title))
    .map((item) => ({ title: str(item.title), location: str(item.location), url: absoluteUrl(str(item.url)) }))
    .slice(0, 10);

  return { founders, jobs };
}
