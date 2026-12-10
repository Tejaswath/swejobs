import { useQuery } from "@tanstack/react-query";

import { JOBTECH_AD_URL, jobReference, parseJobtechApplication, type JobtechApplication } from "@/lib/jobtechAd";
import { parseJobtechContacts, type ReachContact } from "@/lib/reachHuman";

export type JobtechAdInfo = { contacts: ReachContact[]; application: JobtechApplication };

const EMPTY: JobtechAdInfo = { contacts: [], application: { email: null, url: null, reference: null } };

/**
 * The live Platsbanken ad for a JobTech role: listed contacts and how to apply. One fetch per role
 * per hour, shared by "Reach a human" and "Apply by email". Never stored in the shared jobs table.
 */
export function useJobtechAd(jobId: number | null | undefined, sourceName: string | null | undefined) {
  return useQuery({
    queryKey: ["jobtech-ad", jobId],
    enabled: !!jobId && sourceName === "jobtech",
    staleTime: 60 * 60_000,
    retry: false,
    queryFn: async (): Promise<JobtechAdInfo> => {
      const response = await fetch(`${JOBTECH_AD_URL}${jobId}`, { headers: { accept: "application/json" } });
      if (!response.ok) return EMPTY;
      const ad: unknown = await response.json();
      return { contacts: parseJobtechContacts(ad), application: parseJobtechApplication(ad) };
    },
  });
}

/** How the employer takes applications: an email address from the live Platsbanken ad, and the reference to quote. */
export function useApplyMethod(job: { id: number; source_name?: string | null; source_url?: string | null }) {
  const ad = useJobtechAd(job.id, job.source_name);
  return {
    email: ad.data?.application.email ?? null,
    reference: jobReference(job, ad.data?.application),
    loading: ad.isLoading,
  };
}
