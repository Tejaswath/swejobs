import { CheckCircle2, ExternalLink, GripVertical, MoreHorizontal, Pencil, Users } from "lucide-react";
import { useState, type DragEvent } from "react";
import { Link } from "react-router-dom";

import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { TrackedJobWithJob } from "@/hooks/useTrackedJobs";
import { STATUS_LABELS, type ApplicationRow, type ApplicationStatus } from "@/lib/applications";
import { groupForBoard, statusForDrop, type PipelineStage, nextActionLabel } from "@/lib/pipeline";
import { cn } from "@/lib/utils";
import { safeExternalHref } from "@/lib/safeUrl";

const COLUMNS: Array<{ id: PipelineStage; label: string; dot: string; empty: string }> = [
  { id: "saved", label: "Saved", dot: "bg-muted-foreground/60", empty: "Save roles from Explore to plan your week." },
  { id: "applied", label: "Applied", dot: "bg-primary", empty: "Drag a card here or log an application." },
  { id: "interviewing", label: "Interviewing", dot: "bg-info", empty: "Assessments and interviews land here." },
  { id: "offer", label: "Offer", dot: "bg-success", empty: "Fingers crossed." },
  { id: "closed", label: "Closed", dot: "bg-border", empty: "Rejected and withdrawn roles." },
];

const MOVE_TARGETS: Array<{ status: ApplicationStatus; label: string }> = [
  { status: "applied", label: "Applied" },
  { status: "oa", label: "Online assessment" },
  { status: "interviewing", label: "Interviewing" },
  { status: "offer", label: "Offer" },
  { status: "rejected", label: "Rejected" },
  { status: "withdrawn", label: "Withdrawn" },
];

function relativeDays(value: string | null | undefined): string {
  if (!value) return "";
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return "";
  const days = Math.floor((Date.now() - time) / 86_400_000);
  if (days <= 0) return "today";
  if (days < 14) return `${days}d ago`;
  if (days < 60) return `${Math.floor(days / 7)}w ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

export type PipelineBoardProps = {
  applications: ApplicationRow[];
  saved: TrackedJobWithJob[];
  busy?: boolean;
  onMove(application: ApplicationRow, status: ApplicationStatus): void;
  onOpen(application: ApplicationRow): void;
  onPeople(application: ApplicationRow): void;
  onMarkSavedApplied(item: TrackedJobWithJob): void;
};

export function PipelineBoard({ applications, saved, busy, onMove, onOpen, onPeople, onMarkSavedApplied }: PipelineBoardProps) {
  const columns = groupForBoard(applications, saved);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<PipelineStage | null>(null);
  const dragged = dragId ? applications.find((application) => application.id === dragId) ?? null : null;

  const handleDrop = (stage: PipelineStage) => (event: DragEvent) => {
    event.preventDefault();
    setOverColumn(null);
    const id = event.dataTransfer.getData("text/plain") || dragId;
    setDragId(null);
    const application = applications.find((item) => item.id === id);
    if (!application) return;
    const next = statusForDrop(stage, application.status);
    if (next && next !== application.status) onMove(application, next as ApplicationStatus);
  };

  return (
    <div className="-mx-4 snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 pb-2 lg:-mx-6 lg:snap-none lg:px-6">
      <div
        className="grid grid-flow-col auto-cols-[85%] gap-3 sm:auto-cols-[46%] lg:min-w-[1100px] lg:grid-flow-row lg:auto-cols-auto lg:grid-cols-5"
        role="list"
        aria-label="Pipeline board"
      >
        {COLUMNS.map((column) => {
          const items = column.id === "saved" ? columns.saved : columns[column.id];
          const canDrop = column.id !== "saved" && !!dragged && statusForDrop(column.id, dragged.status) !== dragged.status;
          return (
            <section
              key={column.id}
              role="listitem"
              aria-label={`${column.label}, ${items.length}`}
              onDragOver={(event) => {
                if (column.id === "saved" || !dragged) return;
                event.preventDefault();
                setOverColumn(column.id);
              }}
              onDragLeave={() => setOverColumn((current) => (current === column.id ? null : current))}
              onDrop={handleDrop(column.id)}
              className={cn(
                "flex min-h-[420px] snap-start flex-col rounded-xl border border-transparent bg-muted/60 p-2 transition-colors dark:bg-muted/40",
                overColumn === column.id && canDrop && "border-primary/40 bg-brand-soft",
              )}
            >
              <header className="flex items-center gap-2 px-2 pb-2 pt-1">
                <span className={cn("h-2 w-2 rounded-full", column.dot)} aria-hidden />
                <h2 className="text-sm font-semibold">{column.label}</h2>
                <span className="text-xs tabular-nums text-muted-foreground">{items.length}</span>
              </header>
              <div className="flex max-h-[calc(100vh-20rem)] flex-1 flex-col gap-2 overflow-y-auto">
                {items.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">{column.empty}</p>
                ) : column.id === "saved" ? (
                  (items as TrackedJobWithJob[]).map((item) => (
                    <SavedCard key={item.id} item={item} busy={busy} onMarkApplied={() => onMarkSavedApplied(item)} />
                  ))
                ) : (
                  (items as ApplicationRow[]).map((application) => (
                    <ApplicationCard
                      key={application.id}
                      application={application}
                      dragging={dragId === application.id}
                      onDragStart={(event) => {
                        event.dataTransfer.setData("text/plain", application.id);
                        event.dataTransfer.effectAllowed = "move";
                        setDragId(application.id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverColumn(null);
                      }}
                      onMove={(status) => onMove(application, status)}
                      onOpen={() => onOpen(application)}
                      onPeople={() => onPeople(application)}
                    />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function ApplicationCard({
  application,
  dragging,
  onDragStart,
  onDragEnd,
  onMove,
  onOpen,
  onPeople,
}: {
  application: ApplicationRow;
  dragging: boolean;
  onDragStart(event: DragEvent): void;
  onDragEnd(): void;
  onMove(status: ApplicationStatus): void;
  onOpen(): void;
  onPeople(): void;
}) {
  const status = application.status as ApplicationStatus;
  const subStatus = status === "oa" ? "Assessment" : status === "withdrawn" ? STATUS_LABELS.withdrawn : null;
  const nextAction = nextActionLabel(application as unknown as { status: string; applied_at: string | null; updated_at?: string | null });
  return (
    <article
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cn(
        "group relative cursor-grab rounded-lg border border-border bg-card p-3 shadow-card transition-shadow hover:shadow-raised active:cursor-grabbing",
        dragging && "opacity-50",
      )}
    >
      <div className="flex items-start gap-2.5">
        <CompanyAvatar name={application.company} size="sm" />
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpen}
            className="block w-full text-left text-sm font-medium leading-snug text-foreground hover:text-primary focus:outline-none focus-visible:underline"
          >
            <span className="line-clamp-2">{application.job_title}</span>
          </button>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{application.company}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${application.job_title} at ${application.company}`}
              className="-mr-1 -mt-1 h-7 w-7 shrink-0 text-muted-foreground opacity-60 group-hover:opacity-100"
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onClick={onOpen} className="gap-2">
              <Pencil className="h-4 w-4 text-muted-foreground" /> Edit details
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onPeople} className="gap-2">
              <Users className="h-4 w-4 text-muted-foreground" /> People and outreach
            </DropdownMenuItem>
            {safeExternalHref(application.job_url) ? (
              <DropdownMenuItem asChild className="gap-2">
                <a href={safeExternalHref(application.job_url) ?? undefined} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4 text-muted-foreground" /> Open posting
                </a>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Move to</DropdownMenuLabel>
            {MOVE_TARGETS.filter((target) => target.status !== status).map((target) => (
              <DropdownMenuItem key={target.status} onClick={() => onMove(target.status)}>
                {target.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {application.notes ? <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{application.notes}</p> : null}
      <div className="mt-2.5 flex items-center gap-2 text-2xs text-muted-foreground">
        <GripVertical className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden />
        <span className="whitespace-nowrap">Applied {relativeDays(application.applied_at)}</span>
        {nextAction ? (
          <span className={cn("ml-auto whitespace-nowrap font-medium", nextAction.due ? "text-warning" : "text-foreground/80")}>{nextAction.label}</span>
        ) : null}
        {subStatus ? <span className="ml-auto rounded-full bg-muted px-2 py-0.5 font-medium">{subStatus}</span> : null}
      </div>
    </article>
  );
}

function SavedCard({ item, busy, onMarkApplied }: { item: TrackedJobWithJob; busy?: boolean; onMarkApplied(): void }) {
  const title = item.jobs?.headline ?? `Job #${item.job_id}`;
  const company = item.jobs?.employer_name ?? "Unknown company";
  return (
    <article className="rounded-lg border border-border bg-card p-3 shadow-card">
      <div className="flex items-start gap-2.5">
        <CompanyAvatar name={company} size="sm" />
        <div className="min-w-0 flex-1">
          <Link to={`/jobs?selected=${item.job_id}`} className="block text-sm font-medium leading-snug hover:text-primary">
            <span className="line-clamp-2">{title}</span>
          </Link>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{company}</p>
        </div>
      </div>
      <div className="mt-2.5 flex items-center gap-2">
        <span className="whitespace-nowrap text-2xs text-muted-foreground">Saved {relativeDays(item.created_at)}</span>
        <Button size="sm" variant="outline" className="ml-auto h-7 gap-1 px-2 text-xs" disabled={busy} onClick={onMarkApplied}>
          <CheckCircle2 className="h-3.5 w-3.5" /> Mark applied
        </Button>
      </div>
    </article>
  );
}
