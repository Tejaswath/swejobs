/**
 * The apply kit: what the app hands to your AI assistant (a one-line prompt; the SweJobs connector
 * does the rest) and the short note for employers who take applications by email.
 */

/** One line to paste into an AI assistant that has the SweJobs connector. Public job facts only, nothing about the owner. */
export function assistantPrompt(job: { id: number; title: string; company?: string | null }): string {
  const title = job.title.trim();
  const company = (job.company ?? "").trim();
  return `Prepare my application for SweJobs job ${job.id}: ${title}${company ? ` at ${company}` : ""}.`;
}

export type ApplicationEmailInput = {
  title: string;
  reference: string | null;
  ownerName: string;
  pitch: string;
};

/** Subject with the job reference, and a short note that reads fine as it is. The signature is added when the draft is built. */
export function applicationEmail(input: ApplicationEmailInput): { subject: string; body: string } {
  const title = input.title.trim() || "open";
  const reference = input.reference?.trim();
  const owner = input.ownerName.trim();
  const pitch = input.pitch.trim().replace(/[.!]+$/, "");
  const subject = `Application: ${title}${reference ? ` (${reference})` : ""}${owner ? ` – ${owner}` : ""}`;
  const body = [
    "Hello,",
    "",
    `I'm applying for the ${title} role${reference ? ` (${reference})` : ""}. My CV is attached.`,
    "",
    ...(pitch ? [`${pitch}.`, ""] : []),
    "I'd be glad to tell you more about my experience in an interview.",
    "",
    "Best regards,",
  ].join("\n");
  return { subject, body };
}

/** extension/apps-script/Code.gs reports this on ping. Scripts without a version predate attachments. */
export const CURRENT_SCRIPT_VERSION = "2026-12-14";

export function scriptCanAttach(version: string | null | undefined): boolean {
  return !!version && version >= "2026-12-10";
}
