import { ArrowUpRight, EyeOff } from "lucide-react";
import { applyHref } from "@/lib/applyLink";
import { useState, type ReactNode } from "react";

import { LikeButton } from "@/components/jobs/LikeButton";
import { pickTags } from "@/components/jobs/PickBadges";
import { TagLine, type Tag } from "@/components/jobs/TagLine";
import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { companyDisplayName } from "@/lib/companyRegistry";
import { experienceLabel, experienceTierFromRow } from "@/lib/experienceTier";
import { deadlineShort, deadlineShowsInList, jobDisplayTitle, listLocationHint, postedAgeShort } from "@/lib/jobListDisplay";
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
  /** Explore: no subtitle, tighter rows. */
  compact?: boolean;
  /** Quick actions on the card, so you don't have to open a role to dismiss or log it. */
  onHide?: (job: T) => void;
  onMarkApplied?: (job: T) => void;
  /** "More like this": the owner's taste explains picks; the heart trains it. */
  taste?: Taste | null;
  likedIds?: Set<number>;
  onToggleLike?: (job: T) => void;
};

/** "Top picks": rows for sponsors, graduate programmes and target companies, above the regular list. */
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
            Top picks
            <span className="text-micro tabular-nums text-muted-foreground">{jobs.length}</span>
          </h2>
          {compact ? null : <p className="text-meta text-muted-foreground">Visa sponsors, graduate programmes, companies you target and roles like the ones you like.</p>}
        </div>
        {action}
      </div>
      <ul className="divide-y divide-border border-y border-border" aria-label="Top picks">
        {jobs.map((job, index) => {
          const company = companyDisplayName(job.company_canonical ?? null, job.employer_name ?? null);
          const place = listLocationHint(job);
          const age = postedAgeShort(job.published_at ?? null);
          const level = experienceLabel(experienceTierFromRow(job));
          const title = jobDisplayTitle(job);
          const deadline = deadlineShowsInList(job.application_deadline ?? null) ? deadlineShort(job.application_deadline ?? null) : null;
          const tags: Tag[] = [...pickTags(topPick(job, taste))];
          if (level) tags.push({ key: "level", label: level });
          if (deadline) tags.push({ key: "deadline", label: deadline, tone: "soon" });
          return (
            <li
              key={job.id}
              className={cn(
                "group relative flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4",
                index > 0 && !showAll && "hidden sm:flex",
                compact ? "py-2.5" : "py-3",
              )}
            >
              {renderOpen(
                job,
                <div className="flex min-w-0 items-start gap-3">
                  <CompanyAvatar name={company} sourceUrl={job.source_url} size="sm" className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <h3 className="min-w-0 flex-1 truncate text-row font-medium text-foreground">{title}</h3>
                      {age ? <span className="shrink-0 font-mono text-micro text-muted-foreground">{age}</span> : null}
                    </div>
                    <p className="truncate text-meta text-muted-foreground">
                      {company}
                      {place ? ` · ${place}` : ""}
                    </p>
                    <TagLine tags={tags} className="mt-0.5" />
                  </div>
                </div>,
                "block min-w-0 flex-1 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              )}
              <div className="flex shrink-0 items-center gap-1 pl-10 sm:pl-0">
                {job.source_url ? (
                  <a
                    href={applyHref(job) ?? job.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Apply to ${title}`}
                    onClick={() => onApply?.(job)}
                    className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-input bg-transparent px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Apply <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                ) : null}
                {onMarkApplied ? (
                  <button
                    type="button"
                    aria-label={`I applied to ${title}`}
                    onClick={() => onMarkApplied(job)}
                    className="inline-flex h-7 items-center rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    I applied
                  </button>
                ) : null}
                {onToggleLike ? <LikeButton liked={likedIds?.has(job.id) ?? false} onToggle={() => onToggleLike(job)} title={title} className="h-7" /> : null}
                {onHide ? (
                  <button
                    type="button"
                    aria-label={`Not relevant: ${title}`}
                    title="Not relevant"
                    onClick={() => onHide(job)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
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
