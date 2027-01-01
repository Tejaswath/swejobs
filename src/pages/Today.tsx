import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";

import { ApplyPromptBar } from "@/components/jobs/ApplyPromptBar";
import { flagTags, pickTags } from "@/components/jobs/PickBadges";
import { TagLine, type Tag } from "@/components/jobs/TagLine";
import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { StatusDot } from "@/components/ui/status-dot";
import { useAuth } from "@/hooks/useAuth";
import { useHiddenJobs } from "@/hooks/useHiddenJobs";
import { useTrackJob } from "@/hooks/useSavedJobActions";
import { useOpenDoors } from "@/hooks/useOpenDoors";
import { useOutreachTouches, useRecruiters } from "@/hooks/useOutreach";
import { useGmailAccount, useOutreachSettings } from "@/hooks/useOutreachGmail";
import { useSearchDeadline } from "@/hooks/useSearchDeadline";
import { useStartupOutreach } from "@/hooks/useStartups";
import { useTaste } from "@/hooks/useTaste";
import { useTrackedJobs } from "@/hooks/useTrackedJobs";
import { supabase } from "@/integrations/supabase/client";
import { applyHref } from "@/lib/applyLink";
import { markAsked, recordPostingOpen, takeEligiblePrompt, type PendingApply } from "@/lib/applyPrompt";
import { gmailDraftUrl } from "@/lib/appsScript";
import { companyDisplayName } from "@/lib/companyRegistry";
import { eligibilityNote, experienceLabel, experienceTier } from "@/lib/experienceTier";
import { jobDisplayTitle } from "@/lib/jobListDisplay";
import { doorMonth, doorName, mainTitle, WEEKLY_MESSAGES } from "@/lib/openDoors";
import { compareForOwner } from "@/lib/ownerRanking";
import { toLocalIsoDate } from "@/lib/outreach";
import { quickStats } from "@/lib/pipeline";
import { DEFAULT_VIEW_PREFS, loadViewPrefs } from "@/lib/exploreViewState";
import { loadCountries } from "@/lib/jobCountry";
import {
  buildTodayQueue,
  closingShownInExplore,
  closingThisWeek,
  closingWeekEnd,
  followUpsDue,
  todayHeader,
  type QueueItem,
  type QueueJob,
} from "@/lib/today";
import { topPick } from "@/lib/topPick";
import { cn } from "@/lib/utils";
import { jobVisa } from "@/lib/visaTier";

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
  "id, headline, headline_en, lang, employer_name, company_canonical, application_deadline, published_at, source_url, career_stage, years_required_min, is_grad_program, reason_codes, swedish_required, citizenship_required, security_clearance_required, company_tier, consultancy_flag, is_direct_company_source, municipality, remote_flag";
const FRESH_MS = 72 * 3_600_000;

/** Signed-in home: everything waiting on you, most urgent first, one action per row. */
export default function Today({ previousVisitIso }: { previousVisitIso: string | null }) {
  const { user } = useAuth();
  const { deadline } = useSearchDeadline();
  const touchesQuery = useOutreachTouches(user?.id);
  const recruitersQuery = useRecruiters(user?.id);
  const trackedQuery = useTrackedJobs(user?.id);
  const outreachQuery = useStartupOutreach(user?.id);
  const settingsQuery = useOutreachSettings(user?.id);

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
        .lte("application_deadline", closingWeekEnd(now))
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

  // For the empty state: how many roles came in this week, so "nothing waiting" still points somewhere.
  const weekAgo = new Date(Math.floor((Date.now() - 7 * 86_400_000) / 3_600_000) * 3_600_000).toISOString();
  const weekCountQuery = useQuery({
    queryKey: ["today-week-count", weekAgo],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("jobs")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true)
        .eq("is_target_role", true)
        .eq("is_noise", false)
        .eq("swedish_required", false)
        .eq("citizenship_required", false)
        .eq("security_clearance_required", false)
        .gte("published_at", weekAgo);
      if (error) throw error;
      return count ?? 0;
    },
  });

  const { hiddenIds, hide: hideJob } = useHiddenJobs();
  const trackJob = useTrackJob();
  const [applyPrompt, setApplyPrompt] = useState<PendingApply | null>(null);
  const { taste } = useTaste();
  const applications = useMemo(() => applicationsQuery.data ?? [], [applicationsQuery.data]);
  const appliedJobIds = useMemo(
    () => new Set(applications.map((app) => app.job_id).filter((id): id is number => typeof id === "number")),
    [applications],
  );
  const stats = quickStats(applications);

  const drafts = useMemo(
    () => (outreachQuery.data?.rows ?? []).filter((row) => row.status === "drafted" && !!row.gmail_message_id),
    [outreachQuery.data],
  );
  const gmailAccount = useGmailAccount(settingsQuery.data, drafts.length > 0).data ?? null;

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

  const sections = useMemo(() => {
    // Junior-friendly only (senior and 3+ years hidden), nothing you've applied to or marked not relevant.
    const open = (job: TodayJob) => !appliedJobIds.has(job.id) && !hiddenIds.has(job.id) && experienceTier(job) < 3;
    // The same roles Explore's "closing this week" lists with your settings, so "See all N" opens all N.
    const explorePrefs = {
      countries: loadCountries(window.localStorage),
      hideConsultancies: loadViewPrefs(window.localStorage, { sorts: [], lenses: [] }).hideConsultancies ?? DEFAULT_VIEW_PREFS.hideConsultancies,
    };
    const closing = closingThisWeek(
      (closingQuery.data ?? []).filter((job) => open(job) && closingShownInExplore(job, explorePrefs)),
      appliedJobIds,
    ).map((job) => toQueueJob(job, taste));
    const fresh = (newJobsQuery.data ?? [])
      .filter(open)
      .sort((a, b) => compareForOwner(a, b, taste))
      .map((job) => toQueueJob(job, taste));
    const saved = (trackedQuery.data ?? [])
      .filter((row) => row.status === "saved" && row.jobs && !appliedJobIds.has(row.job_id) && !hiddenIds.has(row.job_id))
      .map((row) => ({
        savedAt: row.created_at ?? row.updated_at,
        job: toQueueJob({ ...row.jobs!, published_at: null } as TodayJob, null),
        active: row.jobs!.is_active !== false,
      }));
    return buildTodayQueue(
      {
        closing,
        drafts: drafts.map((row) => ({
          id: row.id,
          company: row.company_name,
          person: row.founder_name || null,
          draftUrl: gmailDraftUrl(row.gmail_message_id!, gmailAccount),
        })),
        saved,
        followUps,
        fresh,
      },
      new Date(),
      { lastVisit: previousVisitIso },
    );
  }, [appliedJobIds, hiddenIds, closingQuery.data, newJobsQuery.data, trackedQuery.data, drafts, gmailAccount, followUps, taste, previousVisitIso]);

  const header = todayHeader({ now: new Date(), deadline, appliedThisWeek: stats.appliedThisWeek, interviewing: stats.interviews });
  const queries = [closingQuery, newJobsQuery, applicationsQuery, trackedQuery, outreachQuery];
  const loading = sections.length === 0 && queries.some((query) => query.isLoading);
  const failed = queries.some((query) => query.isError);

  // Same as Explore: open a posting from here, come back, and Today asks whether you applied.
  useEffect(() => {
    if (!user) return;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      const pending = takeEligiblePrompt(window.sessionStorage, window.localStorage, Date.now());
      if (pending) setApplyPrompt(pending);
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [user]);

  const notePostingOpened = (item: QueueItem) => {
    if (!user || item.jobId === undefined || appliedJobIds.has(item.jobId)) return;
    recordPostingOpen(window.sessionStorage, { jobId: item.jobId, title: item.title, company: item.company, url: item.action.href, at: Date.now() });
  };

  const answerApplyPrompt = (answer: "applied" | "not_for_me" | "later" | "dismiss") => {
    const pending = applyPrompt;
    if (!pending) return;
    markAsked(window.localStorage, pending.jobId);
    setApplyPrompt(null);
    const target = { jobId: pending.jobId, company: pending.company, title: pending.title, url: pending.url };
    if (answer === "applied") trackJob.mutate({ status: "applied", target });
    else if (answer === "later") trackJob.mutate({ status: "saved", target });
    else if (answer === "not_for_me") hideJob(pending.jobId);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <h1 className="font-serif text-page">{header.title}</h1>
        <p className="mt-1 text-meta text-muted-foreground">{header.detail}</p>
        {failed ? (
          <p role="alert" className="mt-2 text-meta text-danger">
            Part of today's list couldn't load. Reload the page to try again.
          </p>
        ) : null}
      </header>

      <WriteToSomeone userId={user?.id} />

      {loading ? (
        <div className="divide-y divide-border border-y border-border" aria-label="Loading" aria-busy="true">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-3 py-3">
              <div className="h-7 w-7 shrink-0 animate-pulse rounded-md bg-muted" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
                <div className="h-2.5 w-1/3 animate-pulse rounded bg-muted" />
              </div>
            </div>
          ))}
        </div>
      ) : sections.length === 0 && failed ? null : sections.length === 0 ? (
        <div className="border-y border-border py-10">
          <p className="text-row">Nothing waiting.</p>
          <Link to="/jobs" className="mt-1 inline-flex items-center gap-1 text-meta font-medium text-primary hover:underline">
            {weekCountQuery.data ? `${weekCountQuery.data.toLocaleString("en-US")} new roles in Explore` : "Browse roles in Explore"}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        sections.map((section) => (
          <section key={section.id} aria-labelledby={`today-${section.id}`}>
            <h2 id={`today-${section.id}`} className="flex items-baseline gap-2 pb-2 text-row font-medium">
              {section.title}
              <span className="font-mono text-micro text-muted-foreground">{section.items.length}</span>
            </h2>
            <ul className="divide-y divide-border border-y border-border" aria-label={section.title}>
              {section.items.map((item) => (
                <QueueRow key={item.key} item={item} onOpenPosting={() => notePostingOpened(item)} />
              ))}
            </ul>
            {section.more ? (
              <Link to={section.more.href} className="mt-2 inline-flex items-center gap-1 text-meta font-medium text-primary hover:underline">
                {section.more.label} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </section>
        ))
      )}
      {applyPrompt ? (
        <ApplyPromptBar
          pending={applyPrompt}
          busy={trackJob.isPending}
          onApplied={() => answerApplyPrompt("applied")}
          onNotForMe={() => answerApplyPrompt("not_for_me")}
          onLater={() => answerApplyPrompt("later")}
          onDismiss={() => answerApplyPrompt("dismiss")}
        />
      ) : null}
    </div>
  );
}

/** Three employers who hired juniors in English and haven't heard from you, until this week's messages are done. */
function WriteToSomeone({ userId }: { userId: string | undefined }) {
  const { rows, thisWeek } = useOpenDoors(userId);
  const next = rows.filter((row) => row.state === "new" && !row.door.agency).slice(0, 3);
  if (!userId || next.length === 0 || thisWeek >= WEEKLY_MESSAGES) return null;
  return (
    <section aria-labelledby="today-write">
      <h2 id="today-write" className="flex items-baseline gap-2 pb-2 text-row font-medium">
        Write to someone
        <span className="font-mono text-micro text-muted-foreground">
          {thisWeek}/{WEEKLY_MESSAGES} this week
        </span>
      </h2>
      <ul className="divide-y divide-border border-y border-border" aria-label="Write to someone">
        {next.map((row) => (
          <li key={row.key} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate text-row text-foreground">{doorName(row.door)}</p>
              <p className="truncate text-meta text-muted-foreground">
                Advertised for {mainTitle(row.door)} in {doorMonth(row.door.last, new Date())}
              </p>
            </div>
            <Link
              to={`/outreach/employers?open=${row.key}`}
              aria-label={`Write to ${doorName(row.door)}`}
              className="inline-flex h-7 shrink-0 items-center rounded-md px-2 text-meta font-medium text-foreground transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Write
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/outreach/employers" className="mt-2 inline-flex items-center gap-1 text-meta font-medium text-primary hover:underline">
        All employers who hired juniors <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </section>
  );
}

/** Company name, Apply link and plain-text tags for a role in the queue. */
function toQueueJob(job: TodayJob, taste: ReturnType<typeof useTaste>["taste"] | null): QueueJob {
  const visa = jobVisa(job);
  const pick = topPick(job, taste);
  const tags: Tag[] = [...pickTags(pick, 1), ...flagTags(job.reason_codes)];
  const level = experienceLabel(experienceTier(job));
  if (level) tags.push({ key: "level", label: level });
  const note = eligibilityNote(job);
  if (note) tags.push({ key: "note", label: note });
  if (visa.tier === "sponsor" && !pick?.reasons.some((reason) => reason.key === "sponsor") && visa.label) {
    tags.push({ key: "visa", label: visa.label, tone: "sponsor" });
  }
  return {
    id: job.id,
    title: jobDisplayTitle(job),
    company: companyDisplayName(job.company_canonical, job.employer_name),
    applyUrl: applyHref(job) ?? null,
    sourceUrl: job.source_url ?? null,
    deadline: job.application_deadline,
    publishedAt: job.published_at,
    tags,
  };
}

function actionAriaLabel(item: QueueItem): string {
  switch (item.action.label) {
    case "Apply":
      return `Apply to ${item.title}`;
    case "Open draft":
      return `Open draft to ${item.title}`;
    case "Follow up":
      return `Follow up: ${item.title}`;
    default:
      return `Open ${item.title}`;
  }
}

/** One row, one action: the title opens the role; the action on the right does the next step. */
function QueueRow({ item, onOpenPosting }: { item: QueueItem; onOpenPosting?: () => void }) {
  const metaClass = item.metaTone === "soon" ? "text-warning" : "text-muted-foreground";
  const body = (
    <>
      <CompanyAvatar name={item.company} sourceUrl={item.sourceUrl} size="sm" className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-row text-foreground">
          {item.isNew ? <StatusDot tone="primary" label="New since your last visit" /> : null}
          <span className="truncate">{item.title}</span>
        </p>
        <p className="truncate text-meta text-muted-foreground">{item.subtitle}</p>
        {item.tags.length > 0 ? <TagLine tags={item.tags} className="mt-0.5" /> : null}
      </div>
    </>
  );
  const actionClass =
    "inline-flex h-7 items-center gap-1 rounded-md px-2 text-meta font-medium text-foreground transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    // Phones: the deadline drops under the title (second grid row), so the title keeps the width.
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
      {item.open ? (
        <Link
          to={item.open}
          className="col-start-1 row-start-1 flex min-w-0 items-start gap-3 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {body}
        </Link>
      ) : (
        <div className="col-start-1 row-start-1 flex min-w-0 items-start gap-3">{body}</div>
      )}
      {item.meta ? (
        <span
          className={cn(
            "col-start-1 row-start-2 mt-0.5 whitespace-nowrap pl-10 font-mono text-micro sm:col-start-2 sm:row-start-1 sm:mt-0 sm:pl-0 sm:pt-1.5",
            metaClass,
          )}
        >
          {item.meta}
        </span>
      ) : null}
      <div className="col-start-2 row-start-1 flex items-center sm:col-start-3">
        {item.action.external ? (
          <a
            href={item.action.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={actionAriaLabel(item)}
            className={actionClass}
            onClick={item.jobId !== undefined ? onOpenPosting : undefined}
          >
            {item.action.label} <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        ) : (
          <Link to={item.action.href} aria-label={actionAriaLabel(item)} className={actionClass}>
            {item.action.label}
          </Link>
        )}
      </div>
    </li>
  );
}
