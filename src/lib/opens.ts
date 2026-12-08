/** Approximate opens from our own tracking image (a third tracker next to Mailsuite and Snov.io). */

/** Opens in the first two minutes after sending are you looking at your own draft or Sent copy. */
const SELF_VIEW_MS = 2 * 60_000;

export function visibleOpens(openEvents: string[] | null | undefined, sentAt: string | null): number {
  if (!sentAt || !openEvents?.length) return 0;
  const after = new Date(sentAt).getTime() + SELF_VIEW_MS;
  return openEvents.filter((event) => new Date(event).getTime() >= after).length;
}

export function startupPixelUrl(supabaseUrl: string, rowId: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/track-pixel?kind=startup&id=${encodeURIComponent(rowId)}`;
}
