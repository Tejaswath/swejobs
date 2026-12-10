import { ArrowUpRight, Bookmark, CheckCircle2, EyeOff, Star } from "lucide-react";
import type { KeyboardEvent } from "react";

import { FitIndicator } from "@/components/jobs/FitIndicator";
import { flagTags, pickTags } from "@/components/jobs/PickBadges";
import { TagLine, type Tag } from "@/components/jobs/TagLine";
import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { StatusDot } from "@/components/ui/status-dot";
import {
  deadlineShort,
  deadlineShowsInList,
  isNewPosting,
  jobDisplayTitle,
  listLocationHint,
  postedAgeShort,
} from "@/lib/jobListDisplay";
import type { TopPick } from "@/lib/topPick";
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
  reason_codes?: readonly string[] | null;
};

type Fit = { label: Parameters<typeof FitIndicator>[0]["label"]; score: number };

export type JobListCardProps = {
  job: JobListCardJob;
  displayEmployer: string;
  careerLabel: string | null;
  /** The field of a target company ("Health", "Climate"), when the job is at one. */
  sectorLabel?: string | null;
  /** Sponsors / Likely sponsors / No sponsorship; nothing when unknown. */
  visa?: { tier: string; label: string | null; reason: string | null } | null;
  /** Sponsors visa / graduate programme / target company: highlighted and badged. */
  pick?: TopPick | null;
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

export function JobListCard({
  job,
  displayEmployer,
  careerLabel,
  sectorLabel,
  visa,
  pick = null,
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
  const deadline = deadlineShowsInList(job.application_deadline) ? deadlineShort(job.application_deadline) : null;
  const ageLabel = postedAgeShort(job.published_at);
  const isNew = isNewPosting(job.published_at);

  // One line of plain facts. Green only for "Sponsors visa", amber only for "Closes …", and only one of them.
  const tags: Tag[] = [...pickTags(pick, 1), ...flagTags(job.reason_codes)];
  if (careerLabel) tags.push({ key: "level", label: careerLabel });
  if (sectorLabel && !pick) tags.push({ key: "sector", label: sectorLabel });
  if (visa?.label && !(pick && visa.tier === "sponsor")) {
    tags.push({
      key: "visa",
      label: visa.label,
      title: visa.reason ?? undefined,
      tone: visa.tier === "sponsor" ? "sponsor" : visa.tier === "no" ? "struck" : visa.tier === "likely" ? "muted" : undefined,
    });
  }
  if (deadline) tags.push({ key: "deadline", label: deadline, tone: "soon" });

  const statusIcons: Array<{ key: string; node: JSX.Element }> = [];
  if (isApplied) {
    statusIcons.push({ key: "applied", node: <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-label="Applied" /> });
  } else if (trackedStatus === "saved") {
    statusIcons.push({ key: "saved", node: <Bookmark className="h-3.5 w-3.5 fill-foreground/10 text-foreground/70" aria-label="Saved" /> });
  }
  if (watched && statusIcons.length < 2) {
    statusIcons.push({
      key: "following",
      node: <Star className="h-3.5 w-3.5 fill-foreground/10 text-foreground/70" aria-label="Following company" />,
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
          "relative flex cursor-pointer gap-3 border-b border-border px-4 py-3 transition-colors duration-150 focus:outline-none focus-visible:bg-accent/60",
          isSelected
            ? "bg-accent before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-primary"
            : pick
              ? "bg-primary/[0.04] hover:bg-accent/60 before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-primary/60"
              : "hover:bg-accent/60",
        )}
      >
        <CompanyAvatar name={displayEmployer} sourceUrl={applyUrl} size="sm" className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <h3
              className={cn(
                "min-w-0 flex-1 text-row leading-snug line-clamp-2",
                !isSelected && isSeen ? "text-muted-foreground" : "text-foreground",
              )}
            >
              {isNew ? <StatusDot tone="primary" label="New today" className="mb-0.5 mr-1.5 align-middle" /> : null}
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

          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-meta text-muted-foreground">
            <span className="truncate">{displayEmployer}</span>
            {locationHint ? (
              <>
                <span aria-hidden className="text-muted-foreground/60">·</span>
                <span className="shrink-0">{locationHint}</span>
              </>
            ) : null}
          </p>

          <div className="mt-1.5 flex min-h-5 items-start gap-3">
            <TagLine tags={tags} className="flex-1" />
            <span className="ml-auto flex min-w-[6.5rem] shrink-0 items-center justify-end group-focus-within:invisible group-hover:invisible">
              {ageLabel ? (
                <span className="font-mono text-micro text-muted-foreground" title="Time since posted">
                  {ageLabel}
                </span>
              ) : null}
            </span>
          </div>
        </div>
      </div>
      <div className="invisible absolute bottom-2.5 right-3 flex items-center gap-1.5 focus-within:visible group-focus-within:visible group-hover:visible">
        <button
          type="button"
          title="Hide this role"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-xs font-medium text-foreground hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Apply <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        ) : null}
      </div>
    </div>
  );
}
