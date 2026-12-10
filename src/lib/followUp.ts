/**
 * When to follow up on an application: two weeks (in calendar days, local time) after its last change,
 * while it's still "applied". Today's Follow up list and Pipeline's "Follow up 24 Dec" both read this.
 */
export const FOLLOW_UP_AFTER_DAYS = 14;

type FollowUpFields = { status: string; applied_at: string | null; updated_at?: string | null };

function localDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function followUpState(
  app: FollowUpFields,
  now: Date = new Date(),
): { dueDay: Date; due: boolean; daysWaiting: number } | null {
  if (app.status !== "applied") return null;
  const times = [app.applied_at, app.updated_at].map((value) => Date.parse(value ?? "")).filter(Number.isFinite);
  if (!times.length) return null;
  const lastDay = localDay(new Date(Math.max(...times)));
  const today = localDay(now);
  // Round, not floor: a day across a daylight-saving change is 23 or 25 hours long.
  const daysWaiting = Math.max(0, Math.round((today.getTime() - lastDay.getTime()) / 86_400_000));
  const dueDay = new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate() + FOLLOW_UP_AFTER_DAYS);
  return { dueDay, due: daysWaiting >= FOLLOW_UP_AFTER_DAYS, daysWaiting };
}
