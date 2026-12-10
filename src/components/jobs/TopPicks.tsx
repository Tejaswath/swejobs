import { ArrowUpRight, Flame } from "lucide-react";
import { applyHref } from "@/lib/applyLink";
import type { ReactNode } from "react";

import { PickBadges } from "@/components/jobs/PickBadges";
import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { Badge } from "@/components/ui/badge";
import { companyDisplayName } from "@/lib/companyRegistry";
import { experienceLabel, experienceTierFromRow } from "@/lib/experienceTier";
import { deadlineShowsInList, formatDeadlineDisplay, jobDisplayTitle, listLocationHint, postedAgeShort } from "@/lib/jobListDisplay";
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
};

/** "Top picks": cards for sponsors, graduate programmes and target companies, above the regular list. */
export function TopPicks<T extends PickJob>({ jobs, renderOpen, onApply, action, className, compact = false }: TopPicksProps<T>) {
  if (jobs.length === 0) return null;
  return (
    <section className={cn("space-y-3", className)} aria-labelledby="top-picks-title">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="top-picks-title" className="flex items-center gap-2 text-heading">
            <Flame className="h-4 w-4 text-primary" aria-hidden /> Top picks
            <span className="text-micro tabular-nums text-muted-foreground">{jobs.length}</span>
          </h2>
          {compact ? null : <p className="text-meta text-muted-foreground">Visa sponsors, graduate programmes and companies you target.</p>}
        </div>
        {action}
      </div>
      <ul
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-3"
        aria-label="Top picks"
      >
        {jobs.map((job) => {
          const company = companyDisplayName(job.company_canonical ?? null, job.employer_name ?? null);
          const place = listLocationHint(job);
          const age = postedAgeShort(job.published_at ?? null);
          const level = experienceLabel(experienceTierFromRow(job));
          const title = jobDisplayTitle(job);
          return (
            <li
              key={job.id}
              className={cn(
                "group relative flex w-[85%] shrink-0 snap-start flex-col rounded-xl border border-border bg-card shadow-card transition-colors hover:border-primary/40 sm:w-auto",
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
                <PickBadges pick={topPick(job)} />
                {level ? <Badge variant="neutral">{level}</Badge> : null}
                {deadlineShowsInList(job.application_deadline ?? null) ? (
                  <Badge variant="neutral">{formatDeadlineDisplay(job.application_deadline ?? null)}</Badge>
                ) : null}
              </div>
              {job.source_url ? (
                <a
                  href={applyHref(job) ?? job.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Apply to ${title}`}
                  onClick={() => onApply?.(job)}
                  className={cn(
                    "inline-flex items-center justify-center gap-1 self-start rounded-md bg-primary text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    compact ? "absolute bottom-3 right-3 h-7 px-2.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100" : "mt-4 h-8 px-3",
                  )}
                >
                  Apply <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
