/**
 * Where "Apply" should go. Some Platsbanken ads only link the employer's careers homepage
 * (Arm's ads point at /emerging-talent), which leaves you hunting for the posting. For those,
 * Apply opens a search for the exact title on the company's own site, so the posting is the
 * first result instead of a menu to dig through.
 */

import { safeExternalHref } from "@/lib/safeUrl";

/** True when the URL is a careers homepage or landing page rather than one posting. */
export function isGenericApplyUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  // Query strings (?adid=, ?jobId=) and long numbers identify a posting.
  if (url.search.length > 1) return false;
  if (/\d{3,}/.test(url.pathname)) return false;
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length === 0) return true;
  if (segments.length === 1) {
    // "/jobs/1" style links have two segments; a lone segment is a landing page unless it
    // looks like an id or a posting slug.
    const only = segments[0];
    return !/^[0-9a-f-]{8,}$/i.test(only) && only.split("-").length < 4;
  }
  return false;
}

export type ApplyLink = { href: string; generic: boolean };

export function applyLink(job: { id?: unknown; headline?: string | null; source_url?: string | null }): ApplyLink | null {
  const raw = safeExternalHref(job.source_url);
  if (!raw) return null;
  if (!isGenericApplyUrl(raw) || !job.headline) return { href: raw, generic: false };
  const host = new URL(raw).hostname.replace(/^www\./, "");
  const query = `"${job.headline.trim()}" site:${host}`;
  return { href: `https://www.google.com/search?q=${encodeURIComponent(query)}`, generic: true };
}

/** The bare href, for places that only need a link. */
export function applyHref(job: Parameters<typeof applyLink>[0]): string | null {
  return applyLink(job)?.href ?? null;
}
