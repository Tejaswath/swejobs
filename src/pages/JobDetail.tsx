import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bookmark } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { AppLayout } from "@/components/AppLayout";
import { ApplyButton, PrepareWithClaudeButton, type ApplyKitJob } from "@/components/jobs/ApplyKit";
import { JobDescriptionPanel } from "@/components/jobs/JobDescriptionPanel";
import { JobFlagTags } from "@/components/jobs/JobFlagTags";
import { JobTimingStrip } from "@/components/jobs/JobTimingStrip";
import { LikeButton } from "@/components/jobs/LikeButton";
import { ReachHumanCard } from "@/components/jobs/ReachHumanCard";
import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useTaste } from "@/hooks/useTaste";
import { supabase } from "@/integrations/supabase/client";
import { buildSweJobsApplication } from "@/lib/applications";
import { companyDisplayName } from "@/lib/companyRegistry";
import { jobDisplayTitle } from "@/lib/jobListDisplay";

const STATUSES = [
  { id: "saved", label: "Saved" },
  { id: "applied", label: "Applied" },
  { id: "interviewing", label: "Interviewing" },
  { id: "rejected", label: "Rejected" },
  { id: "ignored", label: "Not interested" },
] as const;

type JobRecord = {
  id: number;
  headline: string;
  headline_en: string | null;
  description: string | null;
  description_en: string | null;
  employer_name: string | null;
  company_canonical: string | null;
  municipality: string | null;
  region: string | null;
  lang: string | null;
  published_at: string | null;
  remote_flag: boolean | null;
  employment_type: string | null;
  working_hours: string | null;
  occupation_label: string | null;
  source_url: string | null;
  application_deadline: string | null;
  source_name?: string | null;
  reason_codes?: string[] | null;
};

/** "software_engineering" → "Software engineering". */
function tagLabel(tag: string): string {
  const spaced = tag.replace(/[_-]+/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function languageLabel(lang: string | null): string | null {
  if (!lang) return null;
  if (lang === "en") return "English";
  if (lang === "sv") return "Swedish";
  return "English and Swedish";
}

export default function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [showOriginal, setShowOriginal] = useState(false);
  const [applied, setApplied] = useState(false);
  const reachRef = useRef<HTMLElement>(null);
  const { likedIds, toggleLike } = useTaste();
  const onApply = () => {
    setApplied(true);
    window.setTimeout(() => reachRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
  };

  const { data: job, isLoading } = useQuery({
    queryKey: ["job", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs")
        .select(
          "id, headline, headline_en, description, description_en, employer_name, company_canonical, municipality, region, lang, " +
            "published_at, remote_flag, employment_type, working_hours, occupation_label, source_url, application_deadline, source_name, reason_codes",
        )
        .eq("id", Number(id))
        .maybeSingle();
      if (error) throw error;
      return data as unknown as JobRecord | null;
    },
  });

  const { data: tags } = useQuery({
    queryKey: ["job-tags", id],
    queryFn: async () => {
      const { data } = await supabase.from("job_tags").select("tag").eq("job_id", Number(id));
      return data?.map((t) => t.tag) ?? [];
    },
  });

  const { data: tracking } = useQuery({
    queryKey: ["tracked", id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracked_jobs")
        .select("status, notes")
        .eq("job_id", Number(id))
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<string>("saved");

  useEffect(() => {
    if (tracking) {
      setNotes(tracking.notes ?? "");
      setStatus(tracking.status);
    }
  }, [tracking]);

  useEffect(() => {
    if (job) document.title = `${jobDisplayTitle(job)} | SweJobs`;
  }, [job]);

  const upsertTracking = useMutation({
    mutationFn: async (vals: { status: string; notes: string }) => {
      if (!job) throw new Error("Job not loaded.");
      const { error } = await supabase.from("tracked_jobs").upsert(
        { user_id: user!.id, job_id: Number(id), status: vals.status, notes: vals.notes },
        { onConflict: "user_id,job_id" },
      );
      if (error) throw error;

      if (vals.status === "applied") {
        const { error: applicationError } = await supabase.from("applications").upsert(
          buildSweJobsApplication({
            userId: user!.id,
            jobId: Number(id),
            company: job.employer_name ?? "Unknown",
            jobTitle: job.headline,
            jobUrl: job.source_url,
          }),
          { onConflict: "user_id,request_id" },
        );
        if (applicationError) throw applicationError;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tracked", id] });
      qc.invalidateQueries({ queryKey: ["applications", user?.id] });
      toast({ title: "Saved" });
    },
    onError: (e: Error) => toast({ title: "Could not save", description: e.message, variant: "destructive" }),
  });

  if (isLoading) {
    return (
      <AppLayout>
        <div className="space-y-4">
          <div className="h-4 w-24 animate-pulse rounded bg-muted" />
          <div className="h-8 w-2/3 animate-pulse rounded bg-muted" />
          <div className="h-64 animate-pulse rounded-xl bg-muted" />
        </div>
      </AppLayout>
    );
  }

  if (!job) {
    return (
      <AppLayout>
        <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
          <h1 className="text-xl font-semibold">This role is no longer listed</h1>
          <p className="mt-1 text-sm text-muted-foreground">It may have been filled or taken down by the employer.</p>
          <Button asChild className="mt-5">
            <Link to="/jobs">Explore other roles</Link>
          </Button>
        </div>
      </AppLayout>
    );
  }

  const company = companyDisplayName(job.company_canonical, job.employer_name) || "Unknown company";
  const location = [job.municipality, job.region].filter(Boolean).join(", ") || null;
  const facts = [job.remote_flag ? "Remote" : null, job.employment_type, job.working_hours, job.occupation_label].filter(
    (value): value is string => !!value,
  );
  const hasTranslation = job.lang === "sv" && !!job.description_en;
  const kitJob: ApplyKitJob = {
    id: job.id,
    headline: job.headline,
    title: jobDisplayTitle(job),
    company,
    source_name: job.source_name ?? null,
    source_url: job.source_url,
  };
  const markApplied = user ? () => upsertTracking.mutate({ status: "applied", notes }) : undefined;

  return (
    <AppLayout>
      <div className="space-y-6 pb-20 lg:pb-0">
        <Link to="/jobs" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Explore
        </Link>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-6">
            <header className="flex items-start gap-4">
              <CompanyAvatar name={company} size="lg" />
              <div className="min-w-0">
                <h1 className="text-2xl font-semibold leading-tight tracking-tight">{jobDisplayTitle(job)}</h1>
                <p className="mt-1 text-muted-foreground">{company}</p>
                <div className="mt-2">
                  <JobFlagTags reasonCodes={job.reason_codes} />
                </div>
                {facts.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {facts.map((fact) => (
                      <span key={fact} className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
                        {fact}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </header>

            <JobTimingStrip
              deadline={job.application_deadline}
              publishedAt={job.published_at}
              location={location}
              language={languageLabel(job.lang)}
              calendar={{ title: `${jobDisplayTitle(job)} at ${company}`, url: job.source_url, uid: `job-${job.id}` }}
            />

            {tags && tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5" aria-label="Skills">
                {tags.map((tag) => (
                  <span key={tag} className="rounded-full border border-border px-2.5 py-0.5 text-xs">
                    {tagLabel(tag)}
                  </span>
                ))}
              </div>
            ) : null}

            <section className="rounded-xl border border-border bg-card p-5 shadow-card sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="font-semibold">About the role</h2>
                {hasTranslation ? (
                  <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setShowOriginal((value) => !value)}>
                    {showOriginal ? "Show English" : "Show original (Swedish)"}
                  </Button>
                ) : null}
              </div>
              <JobDescriptionPanel description={hasTranslation && !showOriginal ? job.description_en : job.description} />
            </section>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
            <div className="hidden space-y-2 lg:block">
              <ApplyButton
                job={kitJob}
                userId={user?.id}
                applied={tracking?.status === "applied"}
                onMarkApplied={markApplied}
                onOpenPosting={onApply}
                label="Apply on employer site"
                size="lg"
                className="w-full"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {user ? (
                <LikeButton
                  withLabel
                  className="h-9 px-3 text-sm"
                  liked={likedIds.has(job.id)}
                  title={kitJob.title}
                  onToggle={() => toggleLike({ id: job.id, headline: job.headline, employer_name: job.employer_name, source_url: job.source_url })}
                />
              ) : null}
              <PrepareWithClaudeButton job={kitJob} />
            </div>

            <ReachHumanCard
              ref={reachRef}
              jobId={job.id}
              sourceName={job.source_name ?? null}
              sourceUrl={job.source_url}
              description={job.description}
              company={company}
              role={jobDisplayTitle(job)}
              userId={user?.id}
              nudge={applied}
            />

            <section className="rounded-xl border border-border bg-card p-5 shadow-card">
              <h2 className="flex items-center gap-2 font-semibold">
                <Bookmark className="h-4 w-4 text-muted-foreground" /> Track this role
              </h2>
              {!user ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  <Link to="/auth" className="font-medium text-primary hover:underline">
                    Sign in
                  </Link>{" "}
                  to save roles and track applications.
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="job-status">Status</Label>
                    <Select value={status} onValueChange={setStatus}>
                      <SelectTrigger id="job-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUSES.map((option) => (
                          <SelectItem key={option.id} value={option.id}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="job-notes">Notes</Label>
                    <Textarea
                      id="job-notes"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Why it fits, who referred you…"
                      rows={4}
                    />
                  </div>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => upsertTracking.mutate({ status, notes })}
                    disabled={upsertTracking.isPending}
                  >
                    {tracking ? "Update" : "Save"}
                  </Button>
                </div>
              )}
            </section>
          </aside>
        </div>
      </div>
      {job.source_url ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 p-3 backdrop-blur lg:hidden">
          <ApplyButton
            job={kitJob}
            userId={user?.id}
            applied={tracking?.status === "applied"}
            onMarkApplied={markApplied}
            onOpenPosting={onApply}
            label="Apply on employer site"
            size="lg"
            className="w-full"
          />
        </div>
      ) : null}
    </AppLayout>
  );
}
