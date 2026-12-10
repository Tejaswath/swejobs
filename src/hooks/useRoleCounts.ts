import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { RoleCounts } from "@/lib/roleCounts";

/** The landing page and Explore read the same two numbers from here. */
export function useRoleCounts() {
  return useQuery({
    queryKey: ["role-counts"],
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<RoleCounts> => {
      const [eligible, scanned] = await Promise.all([
        supabase
          .from("jobs")
          .select("id", { count: "exact", head: true })
          .eq("is_active", true)
          .eq("is_target_role", true)
          .eq("is_noise", false)
          .eq("swedish_required", false)
          .eq("citizenship_required", false)
          .eq("security_clearance_required", false),
        supabase.from("jobs").select("id", { count: "exact", head: true }).eq("is_active", true),
      ]);
      if (eligible.error) throw eligible.error;
      if (scanned.error) throw scanned.error;
      return { eligible: eligible.count ?? 0, scanned: scanned.count ?? 0 };
    },
  });
}
