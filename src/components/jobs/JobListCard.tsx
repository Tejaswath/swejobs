import { ArrowUpRight, Bookmark, CheckCircle2, EyeOff, Star } from "lucide-react";
import type { KeyboardEvent } from "react";

import { FitIndicator } from "@/components/jobs/FitIndicator";
import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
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
  /** The posting on the company's site; shows a quick Apply on hover. */
  applyUrl?: string | null;
  onApply?(): void;
  onOpen(): void;
  onHide(): void;
};

const FRESH_HOURS = 72;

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
  applyUrl,
  onApply,
  onOpen,
  onHide,
}: JobListCardProps) {
  const title = jobDisplayTitle(job);
  const locationHint = listLocationHint(job);
  const deadlineClass = deadlineUrgencyClass(job.application_deadline);
  const ageLabel = postedAgeShort(job.published_at);
  const isNew = isNewPosting(job.published_at);
  const publishedMs = job.published_at ? Date.parse(job.published_at) : NaN;
  const isFresh = Number.isFinite(publishedMs) && Date.now() - publishedMs < FRESH_HOURS * 3_600_000;

  const statusIcons: Array<{ key: string; node: JSX.Element }> = [];
  if (isApplied) {
    statusIcons.push({ key: "applied", node: <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-label="Applied" /> });
  } else if (trackedStatus === "saved") {
    statusIcons.push({ key: "saved", node: <Bookmark className="h-3.5 w-3.5 fill-primary/20 text-primary" aria-label="Saved" /> });
  }
  if (watched && statusIcons.length < 2) {
    statusIcons.push({
      key: "following",
      node: <Star className="h-3.5 w-3.5 fill-warning/20 text-warning" aria-label="Following company" />,
    });
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onOpen();
    }
  };

  return (
    <div className="group relative">
      <div
        data-job-item
        role="button"
        tabIndex={0}
        aria-label={`Open details for ${title}`}
        aria-current={isSelected ? "true" : undefined}
        onClick={onOpen}
        onKeyDown={handleKeyDown}
        className={cn(
          "relative flex cursor-pointer gap-3 border-b border-border/60 px-4 py-3.5 transition-colors duration-150 focus:outline-none focus-visible:bg-accent/60",
          isSelected
            ? "bg-brand-soft before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-primary"
            : "hover:bg-accent/50",
        )}
      >
        <CompanyAvatar name={displayEmployer || "?"} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <h3
              className={cn(
                "min-w-0 flex-1 text-sm font-semibold leading-snug line-clamp-2",
                !isSelected && isSeen ? "text-muted-foreground" : "text-foreground",
              )}
            >
              {title}
            </h3>
            {fit || statusIcons.length > 0 ? (
              <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                {fit ? <FitIndicator label={fit.label} score={fit.score} /> : null}
                {statusIcons.map((item) => (
                  <span key={item.key}>{item.node}</span>
                ))}
              </div>
            ) : null}
          </div>

          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
            <span className="truncate">{displayEmployer}</span>
            {locationHint ? (
              <>
                <span aria-hidden className="text-border">•</span>
                <span className={cn("shrink-0", job.remote_flag && "text-success")}>{locationHint}</span>
              </>
            ) : null}
          </p>

          <div className="mt-2 flex min-h-5 items-center gap-1.5">
            {deadlineClass ? (
              <span className={cn("inline-flex h-5 items-center rounded-full border px-2 text-2xs font-medium", deadlineClass)}>
                {formatDeadlineDisplay(job.application_deadline)}
              </span>
            ) : null}
            {careerLabel ? (
              <span className="inline-flex h-5 items-center rounded-full bg-muted px-2 text-2xs font-medium capitalize text-muted-foreground">
                {careerLabel}
              </span>
            ) : null}
            <span className="ml-auto flex items-center transition-opacity group-focus-within:opacity-0 group-hover:opacity-0">
              {isNew ? (
                <span className="inline-flex h-5 items-center rounded-full bg-success-soft px-2 text-2xs font-semibold text-success">
                  NEW
                </span>
              ) : ageLabel ? (
                <span
                  className={cn("text-xs tabular-nums", isFresh ? "font-medium text-success" : "text-muted-foreground")}
                  title="Time since posted"
                >
                  {ageLabel}
                </span>
              ) : null}
            </span>
          </div>
        </div>
      </div>
      <div className="absolute bottom-2.5 right-3 flex items-center gap-1.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <button
          type="button"
          title="Hide this role"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-card text-muted-foreground shadow-sm hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Hide ${title}`}
          onClick={onHide}
        >
          <EyeOff className="h-3.5 w-3.5" />
        </button>
        {applyUrl && !isApplied ? (
          <a
            href={applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Apply to ${title}`}
            onClick={(event) => {
              event.stopPropagation();
              onApply?.();
            }}
            className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Apply <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        ) : null}
      </div>
    </div>
  );
}
