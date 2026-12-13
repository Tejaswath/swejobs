/**
 * Links that come from job feeds, scraped pages or stored rows are untrusted. Only absolute
 * http(s) URLs may become an href: anything else (javascript:, data:, file:, relative paths)
 * returns null so the caller renders no link.
 */
export function safeExternalHref(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  return url.protocol === "http:" || url.protocol === "https:" ? value : null;
}
