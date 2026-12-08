import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BellRing, CalendarClock, Sparkles } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "@/hooks/useAuth";
import { useOutreachTouches, useRecruiters } from "@/hooks/useOutreach";
import { supabase } from "@/integrations/supabase/client";
import { companyDisplayName } from "@/lib/companyRegistry";
import { jobDisplayTitle, jobTimingSummary, postedAgeShort } from "@/lib/jobListDisplay";
import { toLocalIsoDate } from "@/lib/outreach";
import { quickStats } from "@/lib/pipeline";
import { closingThisWeek, followUpsDue } from "@/lib/today";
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
};

const JOB_COLUMNS = "id, headline, headline_en, lang, employer_name, company_canonical, application_deadline, published_at";
const NEW_LIMIT = 6;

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

  const since = previousVisitIso ?? new Date(Date.now() - 3 * 86_400_000).toISOString();
  const newJobsQuery = useQuery({
    queryKey: ["today-new", since],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await baseJobsQuery()
        .gte("published_at", since)
        .order("published_at", { ascending: false })
        .limit(30);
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
  const closing = closingThisWeek(closingQuery.data ?? [], appliedJobIds);
  const newJobs = (newJobsQuery.data ?? []).filter((job) => !appliedJobIds.has(job.id)).slice(0, NEW_LIMIT);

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

  const nothingToDo = closing.length === 0 && followUps.length === 0 && newJobs.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Today</h1>
          <p className="text-sm text-muted-foreground">What needs doing now, most urgent first.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm" aria-label="Quick stats">
          {[
            { label: "Applied today", value: stats.appliedToday },
            { label: "This week", value: stats.appliedThisWeek },
            { label: "Interviewing", value: stats.interviews },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg border border-border/50 bg-card/50 px-3 py-2">
              <span className="text-lg font-semibold tabular-nums">{stat.value}</span>
              <span className="ml-2 text-xs text-muted-foreground">{stat.label}</span>
            </div>
          ))}
        </div>
      </div>

      <TodaySection icon={CalendarClock} title="Closing this week" empty="Nothing you haven't applied to closes in the next 7 days.">
        {closing.map((job) => {
          const timing = jobTimingSummary(job.application_deadline, job.published_at);
          return (
            <JobRow
              key={job.id}
              job={job}
              meta={timing.deadlineLabel}
              metaClass={timing.deadlineTone === "urgent" ? "text-rose-300" : timing.deadlineTone === "soon" ? "text-orange-300" : undefined}
            />
          );
        })}
      </TodaySection>

      <TodaySection icon={BellRing} title="Follow-ups due" empty="No follow-ups due. Nice.">
        {followUps.map((item) => (
          <Link
            key={`${item.kind}-${item.id}`}
            to={item.kind === "outreach" ? "/people" : "/applications?stage=applied"}
            className="flex items-center justify-between gap-3 rounded-lg border border-border/50 bg-card/40 px-4 py-2.5 hover:bg-muted/30"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{item.title}</p>
              <p className="truncate text-xs text-muted-foreground">{item.company}</p>
            </div>
            <span className="shrink-0 text-xs text-amber-300">{item.dueLabel}</span>
          </Link>
        ))}
      </TodaySection>

      <TodaySection
        icon={Sparkles}
        title={previousVisitIso ? "New since your last visit" : "New in the last 3 days"}
        empty="No new matching roles yet. The job feed refreshes every 3 hours."
      >
        {newJobs.map((job) => (
          <JobRow key={job.id} job={job} meta={postedAgeShort(job.published_at) === "today" ? "Posted today" : `Posted ${postedAgeShort(job.published_at) ?? ""} ago`} />
        ))}
      </TodaySection>

      {nothingToDo ? (
        <Link to="/jobs" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
          Browse all roles <ArrowRight className="h-4 w-4" />
        </Link>
      ) : null}
    </div>
  );
}

function TodaySection({
  icon: Icon,
  title,
  empty,
  children,
}: {
  icon: typeof CalendarClock;
  title: string;
  empty: string;
  children: React.ReactNode[];
}) {
  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-2 text-sm font-medium">
        <Icon className="h-4 w-4 text-muted-foreground" /> {title}
        {children.length > 0 ? <span className="text-xs text-muted-foreground">{children.length}</span> : null}
      </h2>
      {children.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : <div className="space-y-1.5">{children}</div>}
    </section>
  );
}

function JobRow({ job, meta, metaClass }: { job: TodayJob; meta: string; metaClass?: string }) {
  return (
    <Link
      to={`/jobs?selected=${job.id}`}
      className="flex items-center justify-between gap-3 rounded-lg border border-border/50 bg-card/40 px-4 py-2.5 hover:bg-muted/30"
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{jobDisplayTitle(job)}</p>
        <p className="truncate text-xs text-muted-foreground">{companyDisplayName(job.company_canonical, job.employer_name)}</p>
      </div>
      <span className={cn("shrink-0 text-xs text-muted-foreground", metaClass)}>{meta}</span>
    </Link>
  );
}
