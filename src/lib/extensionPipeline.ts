/** Shared by the extension popup: find a SweJobs role for the current page, save it for later, describe tracker state. */
import { buildUrlLookupCandidates } from "@/lib/jobUrlMatching";

// Minimal shape of the Supabase client the popup passes in (keeps this module free of the SDK).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type QueryClient = { from(table: string): any };

const STATUS_LABELS: Record<string, string> = {
  applied: "Applied",
  oa: "Online assessment",
  interviewing: "Interviewing",
  offer: "Offer",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export function pipelineBannerText(application: { status: string; applied_at?: string | null }): string {
  const label = STATUS_LABELS[application.status] ?? application.status;
  const when = application.applied_at ? new Date(application.applied_at) : null;
  const date =
    when && !Number.isNaN(when.getTime()) ? ` · ${when.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "";
  return `Already in your pipeline · ${label}${date}`;
}

export async function findSweJobsJobByUrl(client: QueryClient, url: string): Promise<{ id: number; headline: string } | null> {
  const candidates = buildUrlLookupCandidates(String(url ?? "").trim());
  if (candidates.length === 0) return null;
  const { data, error } = await client
    .from("jobs")
    .select("id, headline")
    .in("source_url", candidates)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ?? null;
}

export async function saveForLater(client: QueryClient, userId: string, jobId: number): Promise<void> {
  const { error } = await client
    .from("tracked_jobs")
    .upsert({ user_id: userId, job_id: jobId, status: "saved" }, { onConflict: "user_id,job_id" });
  if (error) throw error;
}
