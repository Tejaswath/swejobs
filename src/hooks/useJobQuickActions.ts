import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useAuth } from "@/hooks/useAuth";
import { useHiddenJobs } from "@/hooks/useHiddenJobs";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { buildSweJobsApplication } from "@/lib/applications";

export type QuickActionJob = {
  id: number;
  headline: string;
  employer_name?: string | null;
  source_url?: string | null;
  role_family?: string | null;
};

/** Records what you did with a role, so ranking can learn from it later. Failures are only logged. */
async function recordFeedback(userId: string, job: QuickActionJob, signalType: "apply" | "hide") {
  const { error } = await supabase.from("job_feedback_events").insert({
    user_id: userId,
    job_id: job.id,
    job_external_key: job.source_url?.trim() || `job:${job.id}`,
    signal_type: signalType,
    employer_name: job.employer_name ?? null,
    role_family: job.role_family ?? null,
    job_title: job.headline,
  });
  if (error) console.warn("job_feedback_events insert failed", error.message);
}

/** "I applied" and "Not relevant" from anywhere a role is shown (Top picks on Today and Explore). */
export function useJobQuickActions() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { hide: hideLocally, unhide } = useHiddenJobs();

  const markApplied = useMutation({
    mutationFn: async (job: QuickActionJob) => {
      if (!user) throw new Error("Sign in to track applications.");
      const { error } = await supabase
        .from("tracked_jobs")
        .upsert({ user_id: user.id, job_id: job.id, status: "applied" }, { onConflict: "user_id,job_id" });
      if (error) throw error;
      const { error: applicationError } = await supabase.from("applications").upsert(
        buildSweJobsApplication({
          userId: user.id,
          jobId: job.id,
          company: job.employer_name ?? "Unknown company",
          jobTitle: job.headline,
          jobUrl: job.source_url ?? null,
        }),
        { onConflict: "user_id,request_id" },
      );
      if (applicationError) throw applicationError;
      void recordFeedback(user.id, job, "apply");
    },
    onSuccess: (_data, job) => {
      for (const key of ["today-applications", "applications", "applied-job-ids", "tracked-statuses", "overview-recent-activity", "taste"]) {
        void qc.invalidateQueries({ queryKey: [key, user?.id] });
      }
      void qc.invalidateQueries({ queryKey: ["tracked", job.id] });
      toast({ title: "Added to Applications" });
    },
    onError: (error: Error) => toast({ title: "Could not mark as applied", description: error.message, variant: "destructive" }),
  });

  const hide = useCallback(
    (job: QuickActionJob) => {
      hideLocally(job.id);
      // Two hides of the same kind of role drop that kind from Top picks (see lib/taste.ts).
      if (user) void recordFeedback(user.id, job, "hide").then(() => qc.invalidateQueries({ queryKey: ["taste", user.id] }));
      toast({
        title: "Hidden",
        description: "You won't see this role again.",
      });
      return () => unhide(job.id);
    },
    [hideLocally, unhide, toast, user, qc],
  );

  return { markApplied, hide };
}
