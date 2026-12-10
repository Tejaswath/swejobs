import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { SavedSearchDraft } from "@/lib/savedSearchLink";

export type SavedSearchRow = SavedSearchDraft & { id: number; keywords: string[] | null; remote_only: boolean | null; english_only: boolean | null };

/** Your saved searches (newest first) and a one-click save. Shares its cache with the Saved searches page. */
export function useSavedSearches(userId: string | undefined) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["saved-searches", userId, "menu"],
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("saved_searches")
        .select("id, name, keywords, remote_only, english_only, lens, include_jobtech_in_high_signal")
        .eq("user_id", userId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as SavedSearchRow[];
    },
  });
  const save = useMutation({
    mutationFn: async (draft: SavedSearchDraft) => {
      const { error } = await supabase.from("saved_searches").insert({ user_id: userId!, ...draft });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["saved-searches", userId] }),
  });
  return { searches: query.data ?? [], isLoading: query.isLoading, isError: query.isError, save };
}
