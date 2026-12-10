import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { buildTaste, tasteSignalsFromRows, type ApplicationRow, type FeedbackRow, type Taste } from "@/lib/taste";

export type LikeJob = {
  id: number;
  headline: string;
  employer_name?: string | null;
  source_url?: string | null;
  role_family?: string | null;
};

const LOOKBACK_DAYS = 180;

type TasteRows = { feedback: FeedbackRow[]; applications: ApplicationRow[] };

async function fetchTasteRows(userId: string): Promise<TasteRows> {
  const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();
  const [feedback, applications] = await Promise.all([
    supabase
      .from("job_feedback_events")
      .select("job_id, signal_type, job_title, employer_name, created_at, jobs(headline)")
      .eq("user_id", userId)
      .in("signal_type", ["like", "hide"])
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase.from("applications").select("job_title, company, applied_at, created_at").eq("user_id", userId).gte("created_at", since).limit(500),
  ]);
  // Learning is a bonus: a failed read leaves the starting interests, never an error on screen.
  return {
    feedback: feedback.error ? [] : ((feedback.data ?? []) as unknown as FeedbackRow[]),
    applications: applications.error ? [] : ((applications.data ?? []) as ApplicationRow[]),
  };
}

/**
 * "More like this": the owner's taste (likes, hides, applications; 30-day half-life) and the like
 * toggle. Signed out there is no taste, so visitors never see "Your kind of role".
 */
export function useTaste() {
  const { user } = useAuth();
  const userId = user?.id;
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const key = useMemo(() => ["taste", userId] as const, [userId]);

  const query = useQuery({
    queryKey: key,
    enabled: !!userId,
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: () => fetchTasteRows(userId!),
  });

  const { taste, likedIds } = useMemo((): { taste: Taste | null; likedIds: Set<number> } => {
    if (!userId) return { taste: null, likedIds: new Set() };
    const { signals, likedIds: liked } = tasteSignalsFromRows(query.data?.feedback ?? [], query.data?.applications ?? []);
    return { taste: buildTaste(signals), likedIds: liked };
  }, [userId, query.data]);

  const toggle = useMutation({
    // One at a time: an unlike clicked while the like is still saving runs after it, so the undo sticks.
    scope: { id: "taste-like" },
    mutationFn: async ({ job, like }: { job: LikeJob; like: boolean }) => {
      if (!userId) throw new Error("Sign in to like roles.");
      if (like) {
        const { error } = await supabase.from("job_feedback_events").insert({
          user_id: userId,
          job_id: job.id,
          job_external_key: job.source_url?.trim() || `job:${job.id}`,
          signal_type: "like",
          employer_name: job.employer_name ?? null,
          role_family: job.role_family ?? null,
          job_title: job.headline,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.from("job_feedback_events").delete().eq("user_id", userId).eq("job_id", job.id).eq("signal_type", "like");
        if (error) throw error;
      }
    },
    onMutate: async ({ job, like }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<TasteRows>(key);
      const rows = previous ?? { feedback: [], applications: [] };
      const feedback = like
        ? [{ job_id: job.id, signal_type: "like", job_title: job.headline, employer_name: job.employer_name ?? null, created_at: new Date().toISOString() }, ...rows.feedback]
        : rows.feedback.filter((row) => !(row.signal_type === "like" && row.job_id === job.id));
      queryClient.setQueryData<TasteRows>(key, { ...rows, feedback });
      return { previous };
    },
    onError: (error, _vars, context) => {
      queryClient.setQueryData(key, context?.previous);
      toast({ title: "Couldn't save that", description: String((error as Error).message), variant: "destructive" });
    },
    onSuccess: (_data, { like }) => {
      if (like) toast({ title: "You'll see more roles like this", description: "Similar roles move up in Top picks." });
    },
    // A like during the first load cancels that read; read again so applications and hides come back.
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const toggleLike = useCallback((job: LikeJob) => toggle.mutate({ job, like: !likedIds.has(job.id) }), [toggle, likedIds]);
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: key }), [queryClient, key]);

  return { taste, likedIds, toggleLike, refresh, signedIn: !!userId };
}
