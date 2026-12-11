import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { TagLine } from "@/components/jobs/TagLine";
import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { Button } from "@/components/ui/button";
import { useRoleCounts } from "@/hooks/useRoleCounts";
import { supabase } from "@/integrations/supabase/client";
import { companyDisplayName } from "@/lib/companyRegistry";
import { FLAGGED_CODES } from "@/lib/jobFlags";
import { jobDisplayTitle, postedAgeShort } from "@/lib/jobListDisplay";
import { landingCopy, landingPicks, landingTags } from "@/lib/landing";

type PreviewJob = {
  id: number;
  headline: string;
  headline_en: string | null;
  lang: string | null;
  employer_name: string | null;
  company_canonical: string | null;
  municipality: string | null;
  remote_flag: boolean | null;
  published_at: string | null;
  application_deadline: string | null;
  career_stage: string | null;
  years_required_min: number | null;
  is_grad_program: boolean | null;
  reason_codes: string[] | null;
};

const PREVIEW_COLUMNS =
  "id, headline, headline_en, lang, employer_name, company_canonical, municipality, remote_flag, published_at, application_deadline, career_stage, years_required_min, is_grad_program, reason_codes";

/** The newest roles you can apply to, fetched wide enough that five survive the junior filter. */
function usePreviewRoles() {
  return useQuery({
    queryKey: ["landing-preview", 3],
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
        // Never feature a role flagged "check: may need Swedish / clearance" on the landing page.
        .not("reason_codes", "ov", `{${FLAGGED_CODES.join(",")}}`)
        .not("published_at", "is", null)
        // A role with no description can't be judged, so it never makes the front page.
        .not("description", "is", null)
        .neq("description", "")
        .order("published_at", { ascending: false })
        .limit(25);
      if (error) throw error;
      return landingPicks((data ?? []) as PreviewJob[]);
    },
  });
}

const STEPS = [
  { title: "Find", body: "New roles from company career pages and JobTech. The ones that need Swedish are already gone." },
  { title: "Apply", body: "Open the posting on the company's own site. Come back and SweJobs asks if you applied." },
  { title: "Follow up", body: "Your pipeline says who to nudge and when, two weeks after you apply." },
] as const;

export function Landing() {
  const counts = useRoleCounts();
  const preview = usePreviewRoles();
  const copy = landingCopy(counts.data?.eligible);

  return (
    <div className="mx-auto max-w-6xl">
      <section className="grid gap-10 pb-14 pt-6 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16 lg:pb-20 lg:pt-16">
        <div className="min-w-0 lg:pt-6">
          <h1 className="max-w-xl text-balance font-serif text-[2.75rem] font-normal leading-[1.05] tracking-[-0.015em] sm:text-[3.5rem] lg:text-[4rem]">
            Software jobs in Sweden you can actually apply to.
          </h1>
          <p className="mt-5 max-w-md text-prose text-muted-foreground">{copy.subhead}</p>
          <Button asChild size="lg" className="mt-8">
            <Link to="/jobs">{copy.cta}</Link>
          </Button>
        </div>

        <RoleList jobs={preview.data ?? []} loading={preview.isLoading} failed={preview.isError} onRetry={() => void preview.refetch()} />
      </section>

      <section className="grid gap-10 border-t border-border py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16 lg:py-16">
        <div className="min-w-0">
          <h2 className="text-heading">Why this exists</h2>
          <p className="mt-2 max-w-md text-prose text-muted-foreground">
            I built SweJobs while looking for my first software job in Stockholm. Most listings wanted Swedish or had closed by
            the time I found them, so this checks the boards for roles you can actually get.
          </p>
        </div>
        <ol aria-label="How it works" className="grid gap-8 sm:grid-cols-3 sm:gap-6">
          {STEPS.map((step, index) => (
            <li key={step.title} className="min-w-0">
              <span aria-hidden className="font-mono text-micro text-muted-foreground">
                {index + 1}
              </span>
              <h3 className="mt-1 text-heading">{step.title}</h3>
              <p className="mt-1 text-meta text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function RoleList({ jobs, loading, failed, onRetry }: { jobs: PreviewJob[]; loading: boolean; failed: boolean; onRetry: () => void }) {
  if (failed) {
    return (
      <div className="min-w-0 self-start border-y border-border py-6">
        <p className="text-sm text-muted-foreground">The newest roles couldn't load.</p>
        <Button variant="link" className="h-auto p-0 text-sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }
  if (!loading && jobs.length === 0) {
    // The headline and button still work; an empty box would only look broken.
    return null;
  }
  return (
    <div className="min-w-0">
      <p className="mb-2 text-micro text-muted-foreground">Newest roles</p>
      <ul aria-label="Newest roles" aria-busy={loading || undefined} className="divide-y divide-border border-y border-border">
        {loading
          ? Array.from({ length: 5 }, (_, index) => (
              <li key={index} aria-hidden className="flex items-center gap-3 py-3.5">
                <span className="h-8 w-8 animate-pulse rounded-md bg-muted" />
                <span className="flex-1 space-y-2">
                  <span className="block h-3 w-2/3 animate-pulse rounded bg-muted" />
                  <span className="block h-2.5 w-1/3 animate-pulse rounded bg-muted" />
                </span>
              </li>
            ))
          : jobs.map((job) => {
              const company = companyDisplayName(job.company_canonical, job.employer_name);
              const tags = landingTags(job);
              const age = postedAgeShort(job.published_at);
              return (
                <li key={job.id}>
                  <Link
                    to={`/jobs?selected=${job.id}`}
                    className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <CompanyAvatar name={company} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate text-row group-hover:text-primary">{jobDisplayTitle(job)}</span>
                      <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-meta text-muted-foreground">
                        <span className="truncate">{company}</span>
                        {tags.length ? (
                          <>
                            <span aria-hidden className="text-muted-foreground/50">·</span>
                            <TagLine tags={tags} />
                          </>
                        ) : null}
                      </span>
                    </span>
                    {age ? <span className="self-start pt-0.5 font-mono text-micro text-muted-foreground">{age}</span> : null}
                  </Link>
                </li>
              );
            })}
      </ul>
    </div>
  );
}
