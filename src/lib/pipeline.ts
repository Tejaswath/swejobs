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
