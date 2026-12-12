/**
 * The live JobTech (Platsbanken) ad: how the employer wants applications, and what to quote in a
 * subject line. Read in the browser from jobsearch.api.jobtechdev.se, never stored by the pipeline.
 * Mirrors connector/jobs.py so the app and the connector quote the same reference.
 */

export const JOBTECH_AD_URL = "https://jobsearch.api.jobtechdev.se/ad/";

export type JobtechApplication = {
  email: string | null;
  url: string | null;
  reference: string | null;
};

const EMAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

export function parseJobtechApplication(ad: unknown): JobtechApplication {
  const raw = (ad as { application_details?: unknown } | null)?.application_details;
  const details = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const email = text(details.email)?.toLowerCase() ?? null;
  return {
    email: email && EMAIL.test(email) ? email : null,
    url: text(details.url),
    reference: text(details.reference),
  };
}

const ATS_ID_PATTERNS = [
  /jobs\.ericsson\.com\/(?:careers\/)?(?:job-invite|careers)\/(\d{5,})/,
  /myworkdayjobs\.com\/.*_((?:JR|R|REQ)-?[\dA-Z-]*\d)(?:[/?#]|$)/,
  /greenhouse\.io\/[^/]+\/jobs\/(\d+)/,
  /smartrecruiters\.com\/[^/]+\/(\d{6,})/,
  /\/jobs\/(\d{4,})-[a-z0-9]/,
  /[?&]rmjob=(\d+)/,
  /jobID:(\d+)/,
];

type ReferenceJob = { id: number; source_name?: string | null; source_url?: string | null };

/** What to quote in a subject line: the employer's reference, the ATS job ID, or the Platsbanken ad. */
export function jobReference(job: ReferenceJob, application: JobtechApplication | null | undefined): string | null {
  if (application?.reference) return `Ref. ${application.reference}`;
  const url = job.source_url ?? "";
  for (const pattern of ATS_ID_PATTERNS) {
    const match = pattern.exec(url);
    if (match) return `Job ID ${match[1]}`;
  }
  if (job.source_name === "jobtech" && job.id) return `Platsbanken ad ${job.id}`;
  return null;
}
