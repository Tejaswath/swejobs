import { useQuery } from "@tanstack/react-query";
import { useHiddenJobs } from "@/hooks/useHiddenJobs";
import { useJobQuickActions } from "@/hooks/useJobQuickActions";
import { useTaste } from "@/hooks/useTaste";
import { applyHref } from "@/lib/applyLink";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { TopPicks } from "@/components/jobs/TopPicks";
import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/ui/status-dot";
import { useAuth } from "@/hooks/useAuth";
import { useOutreachTouches, useRecruiters } from "@/hooks/useOutreach";
import { supabase } from "@/integrations/supabase/client";
import { companyDisplayName } from "@/lib/companyRegistry";
import { eligibilityNote, experienceLabel, experienceTier, joinLabels } from "@/lib/experienceTier";
import { jobFlags } from "@/lib/jobFlags";
import { compareForOwner, selectTopPicks } from "@/lib/ownerRanking";
import { jobVisa } from "@/lib/visaTier";
import { formatDeadlineDisplay, jobDisplayTitle, jobTimingSummary, postedAgeShort } from "@/lib/jobListDisplay";
import { toLocalIsoDate } from "@/lib/outreach";
import { PIPELINE_STAGES, countByStage, quickStats } from "@/lib/pipeline";
import { closingThisWeek, followUpsDue, greetingFor } from "@/lib/today";
import { cn } from "@/lib/utils";

type TodayJob = {
  id: number;
  headline: string;
  headline_en: string | null;
  lang: string | null;
  employer_name: string | null;
  company_canonical: string | null;
  application_deadline: string | null;
  published_at: string | null;
  source_url?: string | null;
  career_stage?: string | null;
  years_required_min?: number | null;
  is_grad_program?: boolean | null;
  reason_codes?: string[] | null;
  swedish_required?: boolean | null;
  citizenship_required?: boolean | null;
  security_clearance_required?: boolean | null;
};

const JOB_COLUMNS =
  "id, headline, headline_en, lang, employer_name, company_canonical, application_deadline, published_at, source_url, career_stage, years_required_min, is_grad_program, reason_codes, swedish_required, citizenship_required, security_clearance_required, company_tier, consultancy_flag, municipality, remote_flag";
const NEW_LIMIT = 8;
const FRESH_MS = 72 * 3_600_000;

/** Signed-in home: what needs doing now, in the order you'd do it. */
export default function Today({ previousVisitIso }: { previousVisitIso: string | null }) {
  const { user } = useAuth();
  const touchesQuery = useOutreachTouches(user?.id);
  const recruitersQuery = useRecruiters(user?.id);

  const applicationsQuery = useQuery({
    queryKey: ["today-applications", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("applications")
        .select("id, status, company, job_title, applied_at, updated_at, job_id")
        .eq("user_id", user!.id);
      if (error) throw error;
      return data ?? [];
    },
  });

  const baseJobsQuery = () =>
    supabase
      .from("jobs")
      .select(JOB_COLUMNS)
      .eq("is_active", true)
      .eq("is_target_role", true)
      .eq("is_noise", false)
      .eq("swedish_required", false)
      .eq("citizenship_required", false)
      .eq("security_clearance_required", false);

  const closingQuery = useQuery({
    queryKey: ["today-closing"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const now = new Date();
      const { data, error } = await baseJobsQuery()
        .gte("application_deadline", toLocalIsoDate(now))
        .lte("application_deadline", toLocalIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7)))
        .order("application_deadline", { ascending: true })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as TodayJob[];
    },
  });

  // Top picks look back three weeks: a sponsor or graduate programme is worth it even if not brand new.
  const picksSince = new Date(Math.floor((Date.now() - 21 * 86_400_000) / 3_600_000) * 3_600_000).toISOString();
  const picksQuery = useQuery({
    queryKey: ["today-picks", picksSince],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await baseJobsQuery()
        .gte("published_at", picksSince)
        .order("published_at", { ascending: false })
        .limit(400);
      if (error) throw error;
      return (data ?? []) as TodayJob[];
    },
  });

  // Always the last three days: being early matters more than what you saw last time.
  const since = new Date(Math.floor((Date.now() - FRESH_MS) / 3_600_000) * 3_600_000).toISOString();
  const newJobsQuery = useQuery({
    queryKey: ["today-new", since],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await baseJobsQuery()
        .gte("published_at", since)
        .order("published_at", { ascending: false })
        .limit(80);
      if (error) throw error;
      return (data ?? []) as TodayJob[];
    },
  });

  const { hiddenIds } = useHiddenJobs();
  const quickActions = useJobQuickActions();
  const { taste, likedIds, toggleLike } = useTaste();
  const applications = useMemo(() => applicationsQuery.data ?? [], [applicationsQuery.data]);
  const appliedJobIds = useMemo(
    () => new Set(applications.map((app) => app.job_id).filter((id): id is number => typeof id === "number")),
    [applications],
  );
  const stats = quickStats(applications);
  const closing = closingThisWeek(
    (closingQuery.data ?? []).filter((job) => experienceTier(job) < 3 && !hiddenIds.has(job.id)),
    appliedJobIds,
  );
  // Junior-friendly first (no experience, then 0-2 years, then roles that don't say); senior and 3+ years hidden.
  const newJobs = (newJobsQuery.data ?? [])
    .filter((job) => !appliedJobIds.has(job.id) && !hiddenIds.has(job.id) && experienceTier(job) < 3)
    .sort((a, b) => compareForOwner(a, b, taste))
    .slice(0, NEW_LIMIT);

  const picks = useMemo(
    // Roles you applied to or marked "Not relevant" leave the picks, making room for the next ones.
    () => selectTopPicks(picksQuery.data ?? [], { limit: 6, exclude: new Set([...appliedJobIds, ...hiddenIds]), taste }),
    [picksQuery.data, appliedJobIds, hiddenIds, taste],
  );

  const followUps = useMemo(() => {
    const recruiters = new Map((recruitersQuery.data ?? []).map((recruiter) => [recruiter.id, recruiter]));
    const touches = (touchesQuery.data?.touches ?? []).map((touch) => ({
      id: touch.id,
      recruiter_id: touch.recruiter_id,
      sent_at: touch.sent_at,
      follow_up_on: touch.follow_up_on,
      replied_at: touch.replied_at,
      recruiter_name: recruiters.get(touch.recruiter_id)?.name ?? "Contact",
      company: recruiters.get(touch.recruiter_id)?.company ?? "",
    }));
    return followUpsDue(applications, touches);
  }, [applications, recruitersQuery.data, touchesQuery.data]);

  const savedCountQuery = useQuery({
    queryKey: ["today-saved-count", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, count, error } = await supabase
        .from("tracked_jobs")
        .select("id", { count: "exact" })
        .eq("user_id", user!.id)
        .eq("status", "saved");
      if (error) throw error;
      return count ?? (data ?? []).length;
    },
  });
  const stageCounts = countByStage(applications, savedCountQuery.data ?? 0);
  const closingShown = closing.slice(0, CLOSING_LIMIT);
  const summary = [
    newJobs.length > 0 ? `${newJobs.length} fresh role${newJobs.length === 1 ? "" : "s"}` : null,
    followUps.length > 0 ? `${followUps.length} follow-up${followUps.length === 1 ? "" : "s"} due` : null,
    closing.length > 0 ? `${closing.length} role${closing.length === 1 ? "" : "s"} closing this week` : null,
  ].filter(Boolean);

  const dateText = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const hasStats = stats.appliedToday + stats.appliedThisWeek + stats.interviews > 0;
  const subtitle = [dateText, ...summary, hasStats ? null : "No applications yet this week"].filter(Boolean).join(" · ");

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-serif text-page">{greetingFor()}</h1>
          <p className="mt-1 text-meta text-muted-foreground">{subtitle}</p>
        </div>
        <Button asChild>
          <Link to="/jobs">
            Find roles <ArrowRight />
          </Link>
        </Button>
      </div>

      {hasStats ? (
        <div className="grid grid-cols-3 divide-x divide-border rounded-lg border border-border" aria-label="Quick stats">
          {[
            { label: "Applied today", value: stats.appliedToday },
            { label: "This week", value: stats.appliedThisWeek },
            { label: "Interviewing", value: stats.interviews },
          ].map((stat) => (
            <div key={stat.label} className="px-4 py-3">
              <p className="text-xl font-semibold tabular-nums">{stat.value}</p>
              <p className="text-meta text-muted-foreground">{stat.label}</p>
            </div>
          ))}
        </div>
      ) : null}

      <TopPicks
        jobs={picks}
        onHide={(job) => quickActions.hide(job)}
        onMarkApplied={user ? (job) => quickActions.markApplied.mutate(job) : undefined}
        taste={taste}
        likedIds={likedIds}
        onToggleLike={user ? (job) => toggleLike(job) : undefined}
        renderOpen={(job, children, className) => (
          <Link to={`/jobs?selected=${job.id}`} className={className}>
            {children}
          </Link>
        )}
        action={
          <Link to="/jobs" className="flex shrink-0 items-center gap-1 text-meta font-medium text-primary hover:underline">
            All roles <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <TodaySection
            title="Fresh roles"
            count={newJobs.length}
            loading={newJobsQuery.isLoading}
            empty="Nothing new in the last 3 days. The feed refreshes every 3 hours."
            footer={
              <Link to="/jobs" className="flex items-center gap-1 px-4 py-2.5 text-meta font-medium text-primary hover:bg-accent/60">
                All new roles <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            {newJobs.map((job) => (
              <FreshJobRow key={job.id} job={job} isNewSinceVisit={!!previousVisitIso && (job.published_at ?? "") > previousVisitIso} />
            ))}
          </TodaySection>

          <TodaySection title="Follow-ups due" count={followUps.length} loading={applicationsQuery.isLoading} empty="No follow-ups due.">
            {followUps.map((item) => (
              <Link
                key={`${item.kind}-${item.id}`}
                to={item.kind === "outreach" ? "/people" : "/applications?stage=applied"}
                className={ROW_CLASS}
              >
                <CompanyAvatar name={item.company || item.title} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-row">{item.title}</p>
                  <p className="truncate text-meta text-muted-foreground">{item.company}</p>
                </div>
                <Badge variant="neutral">
                  <StatusDot tone="warning" />
                  {item.dueLabel}
                </Badge>
              </Link>
            ))}
          </TodaySection>
        </div>

        <div className="min-w-0 space-y-6">
          <TodaySection
            title="Closing this week"
            count={closing.length}
            loading={closingQuery.isLoading}
            empty="Nothing you haven't applied to closes in the next 7 days."
            footer={
              closing.length > CLOSING_LIMIT ? (
                <Link to="/jobs?deadline=week" className="flex items-center gap-1 px-4 py-2.5 text-meta font-medium text-primary hover:bg-accent/60">
                  See all {closing.length} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : null
            }
          >
            {closingShown.map((job) => {
              const timing = jobTimingSummary(job.application_deadline, job.published_at);
              return (
                <JobRow
                  key={job.id}
                  job={job}
                  meta={formatDeadlineDisplay(job.application_deadline)}
                  urgent={timing.deadlineTone === "urgent"}
                />
              );
            })}
          </TodaySection>

          <section className="rounded-lg border border-border bg-card">
            <div className="flex h-11 items-center justify-between border-b border-border px-4">
              <h2 className="text-heading">Your pipeline</h2>
              <Link to="/applications" className="text-meta font-medium text-primary hover:underline">
                Open
              </Link>
            </div>
            <ul className="space-y-2.5 p-4">
              {PIPELINE_STAGES.filter((stage) => stage.id !== "all").map((stage) => {
                const value = stageCounts[stage.id];
                const max = Math.max(1, ...PIPELINE_STAGES.filter((s) => s.id !== "all").map((s) => stageCounts[s.id]));
                return (
                  <li key={stage.id}>
                    <Link to={`/applications?stage=${stage.id}`} className="group block">
                      <div className="flex items-center justify-between text-meta">
                        <span className="text-muted-foreground group-hover:text-foreground">{stage.label}</span>
                        <span className="font-medium tabular-nums">{value}</span>
                      </div>
                      <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
                        <div className={cn("h-full rounded-full", STAGE_BAR[stage.id])} style={{ width: `${(value / max) * 100}%` }} />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

const CLOSING_LIMIT = 5;

const ROW_CLASS = "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/60";

const STAGE_BAR: Record<string, string> = {
  saved: "bg-muted-foreground/40",
  applied: "bg-primary",
  interviewing: "bg-warning",
  offer: "bg-success",
  closed: "bg-border",
};

function TodaySection({
  title,
  count,
  empty,
  footer,
  loading = false,
  children,
}: {
  title: string;
  count: number;
  empty: string;
  /** While the first fetch runs: placeholder rows instead of the empty message. */
  loading?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode[];
}) {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <h2 className="flex h-11 items-center gap-2 border-b border-border px-4 text-heading">
        {title}
        {count > 0 ? <span className="text-micro tabular-nums text-muted-foreground">{count}</span> : null}
      </h2>
      {children.length === 0 && loading ? (
        <div className="divide-y divide-border" aria-label="Loading" aria-busy="true">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center gap-3 px-4 py-3">
              <div className="h-7 w-7 shrink-0 animate-pulse rounded-md bg-muted" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
                <div className="h-2.5 w-1/3 animate-pulse rounded bg-muted" />
              </div>
            </div>
          ))}
        </div>
      ) : children.length === 0 ? (
        <p className="px-4 py-8 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="divide-y divide-border" role="list" aria-label={title}>
          {children}
        </div>
      )}
      {footer ? <div className="border-t border-border">{footer}</div> : null}
    </section>
  );
}

/** A new role: open it in Explore, or go straight to the company's posting. */
function FreshJobRow({ job, isNewSinceVisit }: { job: TodayJob; isNewSinceVisit: boolean }) {
  const company = companyDisplayName(job.company_canonical, job.employer_name);
  const age = postedAgeShort(job.published_at);
  const visa = jobVisa(job);
  const level = joinLabels(
    experienceLabel(experienceTier(job)),
    eligibilityNote(job),
    ...jobFlags(job.reason_codes).map((flag) => flag.label),
    visa.tier === "unknown" ? null : visa.label,
  );
  return (
    <div role="listitem" className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/60">
      <Link to={`/jobs?selected=${job.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <CompanyAvatar name={company} sourceUrl={job.source_url} size="sm" />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-row">
            {isNewSinceVisit ? <StatusDot tone="primary" label="New since your last visit" /> : null}
            <span className="truncate">{jobDisplayTitle(job)}</span>
          </p>
          <p className="truncate text-meta text-muted-foreground">
            {company}
            {level ? (
              <>
                <span className="text-muted-foreground/60"> · </span>
                <span className="text-foreground/80">{level}</span>
              </>
            ) : null}
          </p>
        </div>
      </Link>
      {age ? <span className="shrink-0 text-meta tabular-nums text-muted-foreground">{age}</span> : null}
      {job.source_url ? (
        <Button asChild variant="ghost" size="xs" className="shrink-0 text-muted-foreground hover:text-foreground">
          <a href={applyHref(job) ?? job.source_url} target="_blank" rel="noopener noreferrer" aria-label={`Apply to ${jobDisplayTitle(job)}`}>
            Apply <ArrowUpRight />
          </a>
        </Button>
      ) : null}
    </div>
  );
}

function JobRow({ job, meta, urgent }: { job: TodayJob; meta: string; urgent: boolean }) {
  const company = companyDisplayName(job.company_canonical, job.employer_name);
  return (
    <Link to={`/jobs?selected=${job.id}`} className={ROW_CLASS}>
      <CompanyAvatar name={company} sourceUrl={job.source_url} size="sm" />
      <div className="min-w-0">
        <p className="truncate text-row">{jobDisplayTitle(job)}</p>
        <p className="truncate text-meta text-muted-foreground">{company}</p>
      </div>
      <span className={cn("whitespace-nowrap text-meta tabular-nums", urgent ? "font-medium text-danger" : "text-muted-foreground")}>
        {meta}
      </span>
    </Link>
  );
}
