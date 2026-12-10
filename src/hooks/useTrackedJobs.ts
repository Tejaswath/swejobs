import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export const PIPELINE_TRACKED_STATUSES = new Set(["applied", "interviewing", "rejected", "oa", "offer", "withdrawn"]);

export type TrackedJobWithJob = Tables<"tracked_jobs"> & {
  jobs: Pick<
    Tables<"jobs">,
    "id" | "headline" | "headline_en" | "lang" | "employer_name" | "company_canonical" | "municipality" | "source_url" | "application_deadline" | "is_active"
  > | null;
};

/** Saved roles from Explore (tracked_jobs), newest first. Shared by the Pipeline "Saved" tab and its count. */
export function useTrackedJobs(userId: string | undefined) {
  return useQuery({
    queryKey: ["all-tracked", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracked_jobs")
        .select("id, user_id, job_id, status, notes, created_at, updated_at, jobs(id, headline, headline_en, lang, employer_name, company_canonical, municipality, source_url, application_deadline, is_active)")
        .eq("user_id", userId!)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as TrackedJobWithJob[];
    },
  });
}
