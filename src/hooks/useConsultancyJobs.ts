import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { CONSULTANCY_CANONICALS } from "@/lib/consultancies";
import type { ConsultancyJob } from "@/lib/consultancyRanking";
import { JOBS_LIST_STALE_MS } from "@/lib/jobQueries";

/**
 * Active jobs at the curated consultancies: one lean query (no description,
 * ≤300 rows, ~90 KB), cached for 30 minutes like the main list.
 */
export function useConsultancyJobs(enabled = true) {
  return useQuery({
    queryKey: ["consultancy-jobs"],
    enabled,
    staleTime: JOBS_LIST_STALE_MS,
    queryFn: async (): Promise<ConsultancyJob[]> => {
      const { data, error } = await supabase
        .from("jobs")
        .select(
          "id, headline, headline_en, lang, company_canonical, employer_name, published_at, application_deadline, source_url, municipality, career_stage, career_stage_confidence, years_required_min, is_grad_program, swedish_required, citizenship_required, security_clearance_required",
        )
        .eq("is_active", true)
        .eq("is_noise", false)
        .in("company_canonical", CONSULTANCY_CANONICALS)
        .order("published_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return data ?? [];
    },
  });
}
