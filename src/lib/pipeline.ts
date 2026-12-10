import { FOLLOW_UP_AFTER_DAYS } from "@/lib/today";

/** Pipeline stages group application statuses into the few columns people actually think in. */

export type PipelineStage = "saved" | "applied" | "interviewing" | "offer" | "closed";
export type PipelineTab = "all" | PipelineStage;

export const PIPELINE_STAGES: Array<{ id: PipelineTab; label: string }> = [
  { id: "all", label: "All" },
  { id: "saved", label: "Saved" },
  { id: "applied", label: "Applied" },
  { id: "interviewing", label: "Interviewing" },
  { id: "offer", label: "Offer" },
  { id: "closed", label: "Closed" },
];

export function stageForStatus(status: string): Exclude<PipelineStage, "saved"> {
  if (status === "oa" || status === "interviewing") return "interviewing";
  if (status === "offer") return "offer";
  if (status === "rejected" || status === "withdrawn") return "closed";
  return "applied";
}

export function normalizePipelineTab(value: string | null): PipelineTab {
  return PIPELINE_STAGES.some((stage) => stage.id === value) ? (value as PipelineTab) : "all";
}

export function countByStage(apps: Array<{ status: string }>, savedCount: number): Record<PipelineTab, number> {
  const counts: Record<PipelineTab, number> = { all: apps.length, saved: savedCount, applied: 0, interviewing: 0, offer: 0, closed: 0 };
  for (const app of apps) counts[stageForStatus(app.status)] += 1;
  return counts;
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function quickStats(
  apps: Array<{ status: string; applied_at: string }>,
  now: Date = new Date(),
): { appliedToday: number; appliedThisWeek: number; interviews: number } {
  const today = startOfLocalDay(now).getTime();
  const mondayOffset = (now.getDay() + 6) % 7;
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset).getTime();
  let appliedToday = 0;
  let appliedThisWeek = 0;
  let interviews = 0;
  for (const app of apps) {
    if (stageForStatus(app.status) === "interviewing") interviews += 1;
    const applied = Date.parse(app.applied_at);
    if (!Number.isFinite(applied)) continue;
    if (applied >= today) appliedToday += 1;
    if (applied >= weekStart) appliedThisWeek += 1;
  }
  return { appliedToday, appliedThisWeek, interviews };
}

export function isTypingTarget(el: EventTarget | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return el.isContentEditable || el.getAttribute("contenteditable") === "true";
}

const PIPELINE_STATUSES = new Set(["applied", "interviewing", "rejected", "oa", "offer", "withdrawn"]);

export type BoardColumns<A, S> = { saved: S[]; applied: A[]; interviewing: A[]; offer: A[]; closed: A[] };

/** Board view: applications by stage (newest activity first) plus saved roles not yet in the pipeline. */
export function groupForBoard<A extends { status: string; updated_at: string }, S extends { status: string }>(
  apps: A[],
  tracked: S[],
): BoardColumns<A, S> {
  const columns: BoardColumns<A, S> = { saved: [], applied: [], interviewing: [], offer: [], closed: [] };
  const sorted = [...apps].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  for (const app of sorted) columns[stageForStatus(app.status)].push(app);
  columns.saved = tracked.filter((item) => !PIPELINE_STATUSES.has(item.status));
  return columns;
}

/** The status an application gets when dropped on a board column, or null if it can't go there. */
export function statusForDrop(stage: PipelineStage, currentStatus: string): string | null {
  if (stage === "saved") return null;
  if (stageForStatus(currentStatus) === stage) return currentStatus;
  if (stage === "closed") return "rejected";
  return stage;
}

/** Below this many applications a list reads better than a board. */
export const LIST_VIEW_BELOW = 30;

export function defaultPipelineView(applicationCount: number): "list" | "board" {
  return applicationCount < LIST_VIEW_BELOW ? "list" : "board";
}

export const RESPONSE_RATE_MIN_APPS = 10;

/** A response rate means something once ten applications have had two weeks to get a reply. */
export function responseRateReady(apps: Array<{ applied_at: string | null }>, now: Date = new Date()): boolean {
  const cutoff = now.getTime() - FOLLOW_UP_AFTER_DAYS * 86_400_000;
  let old = 0;
  for (const app of apps) {
    const applied = Date.parse(app.applied_at ?? "");
    if (Number.isFinite(applied) && applied <= cutoff) old += 1;
  }
  return old >= RESPONSE_RATE_MIN_APPS;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * The next step on an application still waiting for a reply: follow up two weeks after the last change
 * (the same clock as Today's Follow up list). "Follow up 24 Dec", or "Follow up now" once it's due.
 */
export function nextActionLabel(
  app: { status: string; applied_at: string | null; updated_at?: string | null },
  now: Date = new Date(),
): { label: string; due: boolean } | null {
  if (stageForStatus(app.status) !== "applied") return null;
  const times = [app.applied_at, app.updated_at].map((value) => Date.parse(value ?? "")).filter(Number.isFinite);
  if (!times.length) return null;
  const last = new Date(Math.max(...times));
  const dueDay = new Date(last.getFullYear(), last.getMonth(), last.getDate() + FOLLOW_UP_AFTER_DAYS);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (dueDay <= today) return { label: "Follow up now", due: true };
  return { label: `Follow up ${dueDay.getDate()} ${MONTHS[dueDay.getMonth()]}`, due: false };
}

const STAGE_ORDER: Record<Exclude<PipelineStage, "saved">, number> = { applied: 0, interviewing: 1, offer: 2, closed: 3 };

/** Stage order (applied, interviewing, offer, closed); the order within a stage is kept. */
export function sortByStage<T extends { status: string }>(apps: T[]): T[] {
  return apps
    .map((app, index) => ({ app, index }))
    .sort((a, b) => STAGE_ORDER[stageForStatus(a.app.status)] - STAGE_ORDER[stageForStatus(b.app.status)] || a.index - b.index)
    .map(({ app }) => app);
}
