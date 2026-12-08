import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BellRing, CalendarClock, Check, Filter, MapPin, Puzzle, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { companyDisplayName } from "@/lib/companyRegistry";
import { jobDisplayTitle, jobTimingSummary, postedAgeShort } from "@/lib/jobListDisplay";
import { cn } from "@/lib/utils";

type PreviewJob = {
  id: number;
  headline: string;
  headline_en: string | null;
  lang: string | null;
  employer_name: string | null;
  company_canonical: string | null;
  municipality: string | null;
  published_at: string | null;
  application_deadline: string | null;
};

const PREVIEW_COLUMNS = "id, headline, headline_en, lang, employer_name, company_canonical, municipality, published_at, application_deadline";

function useLandingData() {
  const countQuery = useQuery({
    queryKey: ["landing-count"],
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
        .eq("security_clearance_required", false);
      if (error) throw error;
      return count ?? 0;
    },
  });

  const previewQuery = useQuery({
    queryKey: ["landing-preview"],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs")
        .select(PREVIEW_COLUMNS)
        .eq("is_active", true)
        .eq("is_target_role", true)
        .eq("is_noise", false)
        .eq("swedish_required", false)
        .eq("citizenship_required", false)
        .eq("security_clearance_required", false)
        .not("published_at", "is", null)
        .order("published_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return (data ?? []) as PreviewJob[];
    },
  });

  return { count: countQuery.data, preview: previewQuery.data ?? [], previewLoading: previewQuery.isLoading };
}

const FEATURES = [
  {
    icon: Filter,
    title: "Only roles you can actually get",
    body: "Swedish-only, citizenship and security-clearance roles are filtered out before you ever see them.",
  },
  {
    icon: CalendarClock,
    title: "Deadlines up front",
    body: "Every role shows when it closes and how long it has been open, so nothing slips past you.",
  },
  {
    icon: BellRing,
    title: "A pipeline that keeps itself current",
    body: "Come back from a posting and SweJobs asks if you applied. Follow-ups surface on their own.",
  },
] as const;

const STEPS = [
  { title: "Explore", body: "Fresh roles from company career pages and JobTech, ranked for you." },
  { title: "Apply", body: "Open the posting on the company's own site. One click logs it." },
  { title: "Follow up", body: "Track every stage, contact recruiters and get nudged when it's time." },
] as const;

export function Landing() {
  const { count, preview, previewLoading } = useLandingData();
  const countLabel = typeof count === "number" && count > 0 ? `${count} open roles` : "Open roles";

  return (
    <div className="-mt-6 sm:-mt-8">
      {/* Hero */}
      <section className="relative isolate overflow-x-clip">
        <div className="pointer-events-none absolute inset-x-0 -top-10 -z-10 h-[520px] overflow-hidden">
          <div className="absolute left-[8%] top-0 h-[360px] w-[360px] rounded-full bg-primary/15 blur-3xl dark:bg-primary/10" />
          <div className="absolute right-[6%] top-24 h-[280px] w-[280px] rounded-full bg-sun/20 blur-3xl dark:bg-sun/10" />
        </div>

        <div className="grid items-center gap-12 pb-16 pt-12 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pb-24 lg:pt-20">
          <div className="min-w-0">
            <Link
              to="/jobs"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-card transition-colors hover:text-foreground"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
              </span>
              {countLabel} · refreshed every 3 hours
              <ArrowRight className="h-3 w-3" />
            </Link>
            <h1 className="mt-6 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.4rem]">
              Your next tech role in Sweden,{" "}
              <span className="text-primary">without the noise.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              SweJobs collects fresh software roles from company career pages, filters out the ones you can&apos;t apply to, and keeps
              every application in one calm pipeline.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="gap-2">
                <Link to="/auth?mode=signup">
                  Get started free <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/jobs">Browse roles</Link>
              </Button>
            </div>
            <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><Check className="h-4 w-4 text-success" /> Free</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-4 w-4 text-success" /> English-friendly roles</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-4 w-4 text-success" /> No spam</span>
            </p>
          </div>

          <ProductPreview jobs={preview} loading={previewLoading} />
        </div>
      </section>

      {/* Features */}
      <section className="border-t border-border/70 py-16 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-primary">Why SweJobs</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Less scrolling, more applying.</h2>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="rounded-2xl border border-border bg-card p-6 shadow-card">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-primary">
                <feature.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="border-t border-border/70 py-16 lg:py-20">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div>
            <p className="text-sm font-medium text-primary">How it works</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">From browsing to offer, in one place.</h2>
            <p className="mt-4 max-w-md text-muted-foreground">
              Add the browser extension to log applications from any career page in two clicks.
            </p>
            <p className="mt-4 inline-flex items-center gap-2 text-sm text-muted-foreground">
              <Puzzle className="h-4 w-4 text-primary" /> Works with Greenhouse, Lever, Teamtailor and more.
            </p>
          </div>
          <ol className="space-y-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-4 rounded-2xl border border-border bg-card p-5 shadow-card">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-semibold">{step.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Final call to action */}
      <section className="pb-16 lg:pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-primary px-6 py-12 text-center text-primary-foreground sm:px-12">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sun/30 blur-3xl" />
          <h2 className="relative text-2xl font-semibold tracking-tight sm:text-3xl">Start your search with less noise.</h2>
          <p className="relative mx-auto mt-3 max-w-lg text-primary-foreground/80">
            Free, private, and built for people looking for software roles in Sweden.
          </p>
          <div className="relative mt-7 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" variant="secondary" className="gap-2">
              <Link to="/auth?mode=signup">
                Create your account <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

function ProductPreview({ jobs, loading }: { jobs: PreviewJob[]; loading: boolean }) {
  return (
    <div className="relative min-w-0">
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-overlay">
        <div className="flex items-center gap-2 border-b border-border bg-muted/50 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-danger/50" />
          <span className="h-2.5 w-2.5 rounded-full bg-warning/50" />
          <span className="h-2.5 w-2.5 rounded-full bg-success/50" />
          <span className="ml-3 text-xs font-medium text-muted-foreground">Fresh roles</span>
          <Sparkles className="ml-auto h-3.5 w-3.5 text-sun" />
        </div>
        <ul className="divide-y divide-border">
          {loading
            ? Array.from({ length: 5 }).map((_, index) => (
                <li key={index} className="flex items-center gap-3 px-4 py-3.5">
                  <span className="h-9 w-9 animate-pulse rounded-lg bg-muted" />
                  <span className="flex-1 space-y-2">
                    <span className="block h-3 w-2/3 animate-pulse rounded bg-muted" />
                    <span className="block h-2.5 w-1/3 animate-pulse rounded bg-muted" />
                  </span>
                </li>
              ))
            : jobs.map((job) => {
                const company = companyDisplayName(job.company_canonical, job.employer_name);
                const timing = jobTimingSummary(job.application_deadline, job.published_at);
                const showDeadline = timing.deadlineTone === "urgent" || timing.deadlineTone === "soon";
                return (
                  <li key={job.id}>
                    <Link to={`/jobs?selected=${job.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-accent/50">
                      <CompanyAvatar name={company} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{jobDisplayTitle(job)}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                          {company}
                          {job.municipality ? (
                            <>
                              <span aria-hidden>·</span>
                              <MapPin className="h-3 w-3" />
                              {job.municipality}
                            </>
                          ) : null}
                        </span>
                      </span>
                      {showDeadline ? (
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-2xs font-medium",
                            timing.deadlineTone === "urgent" ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning",
                          )}
                        >
                          Closes soon
                        </span>
                      ) : (
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{postedAgeShort(job.published_at)}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
        </ul>
      </div>

      <div className="absolute -bottom-10 -left-4 hidden w-64 rounded-xl border border-border bg-card p-4 shadow-overlay sm:block lg:-left-10">
        <p className="text-sm font-medium">Did you apply?</p>
        <p className="mt-0.5 text-xs text-muted-foreground">You opened a posting 2 minutes ago.</p>
        <div className="mt-3 flex gap-2">
          <span className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">Yes, I applied</span>
          <span className="rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground">Later</span>
        </div>
      </div>
    </div>
  );
}
