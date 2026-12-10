/** Your own job-search deadline (when a job-seeker permit ends, say). Kept in the account's own settings. */
export const SEARCH_DEADLINE_KEY = "search_deadline";

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function readSearchDeadline(user: { user_metadata?: Record<string, unknown> | null } | null | undefined): string | null {
  const value = user?.user_metadata?.[SEARCH_DEADLINE_KEY];
  return isIsoDate(value) ? value : null;
}
