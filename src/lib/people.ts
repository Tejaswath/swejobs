export type ContactState = "due" | "waiting" | "replied" | "new";

export const CONTACT_STATES: Array<{ id: ContactState | "all"; label: string }> = [
  { id: "all", label: "All" },
  { id: "due", label: "Follow up" },
  { id: "waiting", label: "Waiting" },
  { id: "replied", label: "Replied" },
  { id: "new", label: "Not contacted" },
];

type TouchLike = { replied_at: string | null; follow_up_on: string | null };

/** Where a contact stands, from their latest touch. `today` is a local YYYY-MM-DD date. */
export function contactState(last: TouchLike | null, today: string): ContactState {
  if (!last) return "new";
  if (last.replied_at) return "replied";
  if (last.follow_up_on && last.follow_up_on <= today) return "due";
  return "waiting";
}

export function countByContactState(states: ContactState[]): Record<ContactState | "all", number> {
  const counts: Record<ContactState | "all", number> = { all: states.length, due: 0, waiting: 0, replied: 0, new: 0 };
  for (const state of states) counts[state] += 1;
  return counts;
}

/** Loose company match: "Klarna Bank AB" and "Klarna" are the same employer. */
export function sameCompany(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = (a ?? "").trim().toLowerCase();
  const right = (b ?? "").trim().toLowerCase();
  return !!left && !!right && (left === right || left.includes(right) || right.includes(left));
}

/** Filter chips and search show from this many people; below it they're clutter. */
export const PEOPLE_FILTERS_FROM = 5;

/**
 * A pasted LinkedIn profile link, cleaned up, with a name read from it: "linkedin.com/in/anna-svensson-1a2b3c"
 * gives "Anna Svensson". Null for anything that isn't a person's profile on linkedin.com.
 */
export function parseLinkedInProfile(input: string): { url: string; name: string } | null {
  const raw = input.trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
  const match = url.pathname.match(/^\/in\/([^/]+)\/?$/);
  if (!match) return null;
  let slug: string;
  try {
    slug = decodeURIComponent(match[1]);
  } catch {
    slug = match[1];
  }
  // LinkedIn adds a short id after the name ("-1a2b3c", "-77"): any part with a digit isn't a name.
  const words = slug.split("-").filter((word) => word && !/\d/.test(word));
  // Some profile links are only an id ("/in/a1b2c3"): still a person, with a name to fill in later.
  const name = !words.length
    ? "LinkedIn contact"
    : words.map((word) => word.charAt(0).toLocaleUpperCase("sv") + word.slice(1)).join(" ");
  return { url: `https://www.linkedin.com/in/${match[1]}`, name };
}
