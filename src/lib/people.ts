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
