import { Bookmark, CheckCircle2, EyeOff, Star } from "lucide-react";
import type { KeyboardEvent } from "react";

import { FitIndicator } from "@/components/jobs/FitIndicator";
import { Badge } from "@/components/ui/badge";
import {
  deadlineUrgencyClass,
  formatDeadlineDisplay,
  isNewPosting,
  jobDisplayTitle,
  listLocationHint,
  postedAgeShort,
} from "@/lib/jobListDisplay";
import { cn } from "@/lib/utils";

export type JobListCardJob = {
  id: number;
  headline: string;
  headline_en?: string | null;
  lang?: string | null;
  municipality?: string | null;
  remote_flag?: boolean | null;
  company_tier?: string | null;
  application_deadline?: string | null;
  published_at?: string | null;
};

type Fit = { label: Parameters<typeof FitIndicator>[0]["label"]; score: number };

export type JobListCardProps = {
  job: JobListCardJob;
  displayEmployer: string;
  careerLabel: string | null;
  isSelected: boolean;
  isSeen: boolean;
  isApplied: boolean;
  trackedStatus?: string;
  watched: boolean;
  fit: Fit | null;
  onOpen(): void;
  onHide(): void;
};

export function JobListCard({
  job,
  displayEmployer,
  careerLabel,
  isSelected,
  isSeen,
  isApplied,
  trackedStatus,
  watched,
  fit,
  onOpen,
  onHide,
}: JobListCardProps) {
  const title = jobDisplayTitle(job);
  const locationHint = listLocationHint(job);
  const deadlineClass = deadlineUrgencyClass(job.application_deadline);
  const ageLabel = postedAgeShort(job.published_at);
  const isNew = isNewPosting(job.published_at);

  const statusIcons: Array<{ key: string; node: JSX.Element }> = [];
  if (isApplied) {
    statusIcons.push({ key: "applied", node: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-label="Applied" /> });
  } else if (trackedStatus === "saved") {
    statusIcons.push({ key: "saved", node: <Bookmark className="h-3.5 w-3.5 fill-primary/20 text-primary" aria-label="Saved" /> });
  }
  if (watched && statusIcons.length < 2) {
    statusIcons.push({
      key: "following",
      node: <Star className="h-3.5 w-3.5 fill-amber-400/20 text-amber-400" aria-label="Following company" />,
    });
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onOpen();
    }
  };

  return (
    <div className="relative">
      <div
        data-job-item
        role="button"
        tabIndex={0}
        aria-label={`Open details for ${title}`}
        onClick={onOpen}
        onKeyDown={handleKeyDown}
        className={cn(
          "cursor-pointer rounded-lg border border-transparent px-3 py-3 pr-14 transition-all duration-200 focus:outline-none focus:ring-1 focus:ring-primary/50",
          isSelected && "border-primary/30 bg-primary/5 shadow-sm ring-1 ring-primary/20",
          !isSelected && isSeen && "opacity-60",
          !isSelected && "hover:border-border/60 hover:bg-muted/30",
          !isSelected && job.company_tier === "A" && "border-l-2 border-l-emerald-500/40",
          !isSelected && job.company_tier === "B" && "border-l-2 border-l-sky-500/30",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 flex-1 text-sm font-medium leading-snug line-clamp-1">{title}</h3>
          <div className="flex shrink-0 items-center gap-1.5">
            {fit ? <FitIndicator label={fit.label} score={fit.score} /> : null}
            {statusIcons.map((item) => (
              <span key={item.key}>{item.node}</span>
            ))}
          </div>
        </div>

        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
          <span
            className="flex h-4 w-4 items-center justify-center rounded-full bg-primary/20 text-[9px] font-semibold text-primary"
            aria-hidden
          >
            {(displayEmployer || "?").charAt(0).toUpperCase()}
          </span>
          <span className="line-clamp-1">{displayEmployer}</span>
          {isNew ? (
            <span className="ml-auto inline-flex h-4 shrink-0 items-center rounded-full border border-emerald-500/40 bg-emerald-500/15 px-1.5 text-[9px] font-semibold text-emerald-200">
              NEW
            </span>
          ) : ageLabel ? (
            <span className="ml-auto shrink-0 text-[10px] tabular-nums" title="Time since posted">
              {ageLabel}
            </span>
          ) : null}
        </p>
        {locationHint || careerLabel || deadlineClass ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {locationHint ? (
              <Badge
                variant="outline"
                className={cn(
                  "h-4 px-1.5 text-[9px] font-normal",
                  job.remote_flag ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200" : "text-muted-foreground",
                )}
              >
                {locationHint}
              </Badge>
            ) : null}
            {careerLabel ? (
              <Badge variant="outline" className="h-4 px-1.5 text-[9px] font-normal capitalize text-muted-foreground">
                {careerLabel}
              </Badge>
            ) : null}
            {deadlineClass ? (
              <Badge variant="outline" className={cn("h-4 px-1.5 text-[9px] font-normal", deadlineClass)}>
                {formatDeadlineDisplay(job.application_deadline)}
              </Badge>
            ) : null}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        className="absolute right-2 top-2.5 inline-flex h-6 items-center rounded border border-border/50 bg-background/80 px-1.5 text-[9px] text-muted-foreground hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
        aria-label={`Hide ${title}`}
        onClick={onHide}
      >
        <EyeOff className="mr-0.5 h-2.5 w-2.5" />
        Hide
      </button>
    </div>
  );
}
