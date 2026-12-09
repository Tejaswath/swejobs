import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, BellRing, CalendarClock, MessagesSquare, Send, Sparkles, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useOutreachTouches, useRecruiters } from "@/hooks/useOutreach";
import { supabase } from "@/integrations/supabase/client";
import { companyDisplayName } from "@/lib/companyRegistry";
import { compareByExperience, experienceLabel, experienceTier } from "@/lib/experienceTier";
import { jobDisplayTitle, jobTimingSummary, postedAgeShort } from "@/lib/jobListDisplay";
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
};

const JOB_COLUMNS =
  "id, headline, headline_en, lang, employer_name, company_canonical, application_deadline, published_at, source_url, career_stage, years_required_min, is_grad_program";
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

  const applications = useMemo(() => applicationsQuery.data ?? [], [applicationsQuery.data]);
  const appliedJobIds = useMemo(
    () => new Set(applications.map((app) => app.job_id).filter((id): id is number => typeof id === "number")),
    [applications],
  );
  const stats = quickStats(applications);
  const closing = closingThisWeek(
    (closingQuery.data ?? []).filter((job) => experienceTier(job) < 3),
    appliedJobIds,
  );
  // Junior-friendly first (no experience, then 0-2 years, then roles that don't say); senior and 3+ years hidden.
  const newJobs = (newJobsQuery.data ?? [])
    .filter((job) => !appliedJobIds.has(job.id) && experienceTier(job) < 3)
    .sort(compareByExperience)
    .slice(0, NEW_LIMIT);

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

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-sm text-muted-foreground">
            {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{greetingFor()}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {summary.length > 0 ? `${summary.join(" · ")}.` : "You're all caught up. Here's what's new."}
          </p>
        </div>
        <Button asChild>
          <Link to="/jobs">
            Find roles <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-3" aria-label="Quick stats">
        {[
          { label: "Applied today", value: stats.appliedToday, icon: Send },
          { label: "This week", value: stats.appliedThisWeek, icon: TrendingUp },
          { label: "Interviewing", value: stats.interviews, icon: MessagesSquare },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
            <stat.icon className="h-4 w-4 text-muted-foreground" aria-hidden />
            <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">{stat.value}</p>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">{stat.label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <TodaySection
            icon={Sparkles}
            title="Fresh roles"
            count={newJobs.length}
            empty="Nothing new in the last 3 days. The feed refreshes every 3 hours."
            footer={
              <Link to="/jobs" className="flex items-center justify-center gap-1 px-4 py-2.5 text-sm font-medium text-primary hover:bg-accent/50">
                All new roles <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            {newJobs.map((job) => (
              <FreshJobRow key={job.id} job={job} isNewSinceVisit={!!previousVisitIso && (job.published_at ?? "") > previousVisitIso} />
            ))}
          </TodaySection>

          <TodaySection
            icon={BellRing}
            title="Follow-ups due"
            count={followUps.length}
            empty="No follow-ups due. Nice."
          >
            {followUps.map((item) => (
              <Link
                key={`${item.kind}-${item.id}`}
                to={item.kind === "outreach" ? "/people" : "/applications?stage=applied"}
                className={ROW_CLASS}
              >
                <CompanyAvatar name={item.company || item.title} size="sm" className="row-span-2 sm:row-span-1" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{item.company}</p>
                </div>
                <span className={cn(PILL_CLASS, "bg-warning-soft text-warning")}>{item.dueLabel}</span>
              </Link>
            ))}
          </TodaySection>

        </div>

        <div className="min-w-0 space-y-6">
          <TodaySection
            icon={CalendarClock}
            title="Closing this week"
            count={closing.length}
            empty="Nothing you haven't applied to closes in the next 7 days."
            footer={
              closing.length > CLOSING_LIMIT ? (
                <Link to="/jobs?deadline=week" className="flex items-center justify-center gap-1 px-4 py-2.5 text-sm font-medium text-primary hover:bg-accent/50">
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
                  meta={timing.deadlineLabel}
                  metaClass={
                    timing.deadlineTone === "urgent"
                      ? "bg-danger-soft text-danger"
                      : timing.deadlineTone === "soon"
                        ? "bg-warning-soft text-warning"
                        : "bg-muted text-muted-foreground"
                  }
                />
              );
            })}
          </TodaySection>

          <section className="rounded-xl border border-border bg-card p-5 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Your pipeline</h2>
              <Link to="/applications" className="text-sm font-medium text-primary hover:underline">
                Open
              </Link>
            </div>
            <ul className="mt-4 space-y-2.5">
              {PIPELINE_STAGES.filter((stage) => stage.id !== "all").map((stage) => {
                const value = stageCounts[stage.id];
                const max = Math.max(1, ...PIPELINE_STAGES.filter((s) => s.id !== "all").map((s) => stageCounts[s.id]));
                return (
                  <li key={stage.id}>
                    <Link to={`/applications?stage=${stage.id}`} className="group block">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground group-hover:text-foreground">{stage.label}</span>
                        <span className="font-medium tabular-nums">{value}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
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

/** Avatar, text, pill. On phones the pill drops under the text so titles keep their room. */
const ROW_CLASS =
  "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 px-4 py-3 transition-colors hover:bg-accent/50 sm:grid-cols-[auto_minmax(0,1fr)_auto]";
const PILL_CLASS = "col-start-2 justify-self-start whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium sm:col-start-3 sm:row-start-1";

const STAGE_BAR: Record<string, string> = {
  saved: "bg-muted-foreground/50",
  applied: "bg-primary",
  interviewing: "bg-info",
  offer: "bg-success",
  closed: "bg-border",
};

function TodaySection({
  icon: Icon,
  title,
  count,
  empty,
  footer,
  children,
}: {
  icon: typeof CalendarClock;
  title: string;
  count: number;
  empty: string;
  footer?: React.ReactNode;
  children: React.ReactNode[];
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <h2 className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-semibold">
        <Icon className="h-4 w-4 text-muted-foreground" /> {title}
        {count > 0 ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{count}</span> : null}
      </h2>
      {children.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="divide-y divide-border/70" role="list" aria-label={title}>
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
  const level = experienceLabel(experienceTier(job));
  return (
    <div role="listitem" className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/50">
      <Link to={`/jobs?selected=${job.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <CompanyAvatar name={company} size="sm" />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate text-sm font-medium">
            {isNewSinceVisit ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-label="New since your last visit" /> : null}
            <span className="truncate">{jobDisplayTitle(job)}</span>
          </p>
          <p className="truncate text-xs text-muted-foreground">{company}</p>
        </div>
      </Link>
      {level ? (
        <span className="hidden shrink-0 rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success sm:inline">{level}</span>
      ) : null}
      {age ? <span className="shrink-0 text-xs font-medium tabular-nums text-success">{age}</span> : null}
      {job.source_url ? (
        <a
          href={job.source_url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Apply to ${jobDisplayTitle(job)}`}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Apply <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      ) : null}
    </div>
  );
}

function JobRow({ job, meta, metaClass }: { job: TodayJob; meta: string; metaClass?: string }) {
  const company = companyDisplayName(job.company_canonical, job.employer_name);
  return (
    <Link to={`/jobs?selected=${job.id}`} className={ROW_CLASS}>
      <CompanyAvatar name={company} size="sm" className="row-span-2 sm:row-span-1" />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{jobDisplayTitle(job)}</p>
        <p className="truncate text-xs text-muted-foreground">{company}</p>
      </div>
      <span className={cn(PILL_CLASS, metaClass ?? "px-0 text-muted-foreground sm:px-2.5")}>{meta}</span>
    </Link>
  );
}
