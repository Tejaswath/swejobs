import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import type { TrackedJobWithJob } from "@/hooks/useTrackedJobs";
import { supabase } from "@/integrations/supabase/client";
import { buildSweJobsApplication } from "@/lib/applications";

/** Turn a saved role into an application and drop it from saved. Shared by the Saved list and the board. */
export function useMarkSavedApplied() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: TrackedJobWithJob) => {
      const job = item.jobs;
      if (!job) throw new Error("Job details are missing for this saved item.");

      const application = buildSweJobsApplication({
        userId: user!.id,
        jobId: item.job_id,
        company: job.employer_name ?? "Unknown company",
        jobTitle: job.headline ?? `Job #${item.job_id}`,
        jobUrl: job.source_url,
      });

      const { error: insertError } = await supabase.from("applications").insert(application);
      if (insertError) {
        const isDuplicate = insertError.code === "23505" || /duplicate|already exists/i.test(insertError.message ?? "");
        if (!isDuplicate) throw insertError;
      }

      const { error: deleteError } = await supabase.from("tracked_jobs").delete().eq("id", item.id);
      if (deleteError) throw deleteError;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["all-tracked", user?.id] });
      void qc.invalidateQueries({ queryKey: ["applications", user?.id] });
      toast({ title: "Marked as applied" });
    },
    onError: (error: Error) => {
      toast({ title: "Could not mark as applied", description: error.message, variant: "destructive" });
    },
  });
}

export type TrackJobTarget = { jobId: number; company: string; title: string; url: string | null };

/** Mark a role applied (adds it to your pipeline) or saved, from anywhere outside Explore. */
export function useTrackJob() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ status, target }: { status: "applied" | "saved"; target: TrackJobTarget }) => {
      if (!user) throw new Error("Sign in to track roles.");
      const { error } = await supabase
        .from("tracked_jobs")
        .upsert({ user_id: user.id, job_id: target.jobId, status }, { onConflict: "user_id,job_id" });
      if (error) throw error;
      if (status === "applied") {
        const { error: applicationError } = await supabase.from("applications").upsert(
          buildSweJobsApplication({ userId: user.id, jobId: target.jobId, company: target.company, jobTitle: target.title, jobUrl: target.url }),
          { onConflict: "user_id,request_id" },
        );
        if (applicationError) throw applicationError;
      }
    },
    onSuccess: (_data, { status }) => {
      for (const key of ["all-tracked", "applications", "today-applications", "tracked-statuses", "applied-job-ids"]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
      toast({ title: status === "applied" ? "Added to your pipeline" : "Saved" });
    },
    onError: (error: Error) => toast({ title: "Couldn't update this role", description: error.message, variant: "destructive" }),
  });
}
