import { ArrowUpRight, CheckCircle2, EyeOff, Flame } from "lucide-react";
import { applyHref } from "@/lib/applyLink";
import { useState, type ReactNode } from "react";

import { LikeButton } from "@/components/jobs/LikeButton";
import { PickBadges } from "@/components/jobs/PickBadges";
import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { Badge } from "@/components/ui/badge";
import { companyDisplayName } from "@/lib/companyRegistry";
import { experienceLabel, experienceTierFromRow } from "@/lib/experienceTier";
import { deadlineShowsInList, formatDeadlineDisplay, jobDisplayTitle, listLocationHint, postedAgeShort } from "@/lib/jobListDisplay";
import type { Taste } from "@/lib/taste";
import { topPick } from "@/lib/topPick";
import { cn } from "@/lib/utils";

export type PickJob = {
  id: number;
  headline: string;
  headline_en?: string | null;
  lang?: string | null;
  employer_name?: string | null;
  company_canonical?: string | null;
  municipality?: string | null;
  remote_flag?: boolean | null;
  published_at?: string | null;
  application_deadline?: string | null;
  source_url?: string | null;
  role_family?: string | null;
};

type TopPicksProps<T extends PickJob> = {
  jobs: T[];
  /** Opens the role (Explore's side panel, or a link). */
  renderOpen: (job: T, children: ReactNode, className: string) => ReactNode;
  onApply?: (job: T) => void;
  action?: ReactNode;
  className?: string;
  /** Explore: no subtitle, tighter cards, Apply on the badge row. */
  compact?: boolean;
  /** Quick actions on the card, so you don't have to open a role to dismiss or log it. */
  onHide?: (job: T) => void;
  onMarkApplied?: (job: T) => void;
  /** "More like this": the owner's taste explains picks; the heart trains it. */
  taste?: Taste | null;
  likedIds?: Set<number>;
  onToggleLike?: (job: T) => void;
};

/** "Top picks": cards for sponsors, graduate programmes and target companies, above the regular list. */
export function TopPicks<T extends PickJob>({
  jobs,
  renderOpen,
  onApply,
  action,
  className,
  compact = false,
  onHide,
  onMarkApplied,
  taste = null,
  likedIds,
  onToggleLike,
}: TopPicksProps<T>) {
  // Phones show the best pick and a "See N more" button; wider screens show the grid.
  const [showAll, setShowAll] = useState(false);
  if (jobs.length === 0) return null;
  return (
    <section className={cn("space-y-3", className)} aria-labelledby="top-picks-title">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="top-picks-title" className="flex items-center gap-2 text-heading">
            <Flame className="h-4 w-4 text-primary" aria-hidden /> Top picks
            <span className="text-micro tabular-nums text-muted-foreground">{jobs.length}</span>
          </h2>
          {compact ? null : <p className="text-meta text-muted-foreground">Visa sponsors, graduate programmes, companies you target and roles like the ones you like.</p>}
        </div>
        {action}
      </div>
      <ul
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
        aria-label="Top picks"
      >
        {jobs.map((job, index) => {
          const company = companyDisplayName(job.company_canonical ?? null, job.employer_name ?? null);
          const place = listLocationHint(job);
          const age = postedAgeShort(job.published_at ?? null);
          const level = experienceLabel(experienceTierFromRow(job));
          const title = jobDisplayTitle(job);
          return (
            <li
              key={job.id}
              className={cn(
                "group relative flex min-w-0 flex-col rounded-xl border border-border bg-card shadow-card transition-colors hover:border-primary/40",
                index > 0 && !showAll && "hidden sm:flex",
                compact ? "p-3" : "p-4",
              )}
            >
              <span aria-hidden className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
              {renderOpen(
                job,
                <>
                  <div className="flex items-center gap-2.5">
                    <CompanyAvatar name={company || "?"} size="sm" />
                    <p className="min-w-0 flex-1 truncate text-meta text-muted-foreground">
                      {company}
                      {place ? ` · ${place}` : ""}
                    </p>
                    {age ? <span className="shrink-0 text-micro tabular-nums text-muted-foreground">{age}</span> : null}
                  </div>
                  <h3 className="mt-2.5 line-clamp-2 text-row font-medium leading-snug text-foreground">{title}</h3>
                </>,
                "block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md",
              )}
              <div className={cn("flex flex-wrap items-center gap-1.5", compact ? "mt-2" : "mt-3")}>
                <PickBadges pick={topPick(job, taste)} />
                {level ? <Badge variant="neutral">{level}</Badge> : null}
                {deadlineShowsInList(job.application_deadline ?? null) ? (
                  <Badge variant="neutral">{formatDeadlineDisplay(job.application_deadline ?? null)}</Badge>
                ) : null}
              </div>
              <div className={cn("flex items-center gap-1.5", compact ? "mt-2.5" : "mt-auto pt-4")}>
                {job.source_url ? (
                  <a
                    href={applyHref(job) ?? job.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Apply to ${title}`}
                    onClick={() => onApply?.(job)}
                    className={cn(
                      "inline-flex items-center justify-center gap-1 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      compact ? "h-7" : "h-8",
                    )}
                  >
                    Apply <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                ) : null}
                {onMarkApplied ? (
                  <button
                    type="button"
                    aria-label={`I applied to ${title}`}
                    onClick={() => onMarkApplied(job)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      compact ? "h-7" : "h-8",
                    )}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> I applied
                  </button>
                ) : null}
                {onToggleLike ? (
                  <LikeButton
                    liked={likedIds?.has(job.id) ?? false}
                    onToggle={() => onToggleLike(job)}
                    title={title}
                    className={cn("ml-auto", compact ? "h-7" : "h-8")}
                  />
                ) : null}
                {onHide ? (
                  <button
                    type="button"
                    aria-label={`Not relevant: ${title}`}
                    title="Not relevant"
                    onClick={() => onHide(job)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      onToggleLike ? null : "ml-auto",
                      compact ? "h-7" : "h-8",
                    )}
                  >
                    <EyeOff className="h-3.5 w-3.5" /> <span className={compact ? "sr-only" : undefined}>Not relevant</span>
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {jobs.length > 1 && !showAll ? (
        <button type="button" onClick={() => setShowAll(true)} className="text-meta font-medium text-primary hover:underline sm:hidden">
          See {jobs.length - 1} more
        </button>
      ) : null}
    </section>
  );
}
