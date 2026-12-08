import type { YcJob } from "./startups";

/** Builds one outreach email: template + founder/company + the owner's signature links (+ optional open pixel). */

export type DraftVars = { first_name: string; company: string; one_liner: string; role: string };
export type SignatureProfile = {
  full_name: string;
  headline: string;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
};

export const DEFAULT_TEMPLATE = {
  subject: "{role} at {company}",
  body: [
    "Hi {first_name},",
    "",
    "I came across {company} ({one_liner}) and would love to help build it as a {role}.",
    "",
    "I'm a software engineer who ships end to end. My work is linked below. Would you be open to a short chat?",
    "",
    "Thanks,",
  ].join("\n"),
};

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function fill(text: string, vars: DraftVars): string {
  return text.replace(/\{(first_name|company|one_liner|role)\}/g, (_, key: keyof DraftVars) => vars[key] ?? "");
}

export function buildDraft(input: {
  subject: string;
  body: string;
  vars: DraftVars;
  profile: SignatureProfile;
  pixelUrl: string | null;
}): { subject: string; html: string; text: string } {
  const { profile } = input;
  const subject = fill(input.subject, input.vars).replace(/\s+/g, " ").trim();
  const body = fill(input.body, input.vars).trim();

  const links = [
    { label: "LinkedIn", url: profile.linkedin_url },
    { label: "GitHub", url: profile.github_url },
    { label: "Portfolio", url: profile.portfolio_url },
  ].filter((link) => link.url.trim());
  const nameLines = [profile.full_name, profile.headline].map((line) => line.trim()).filter(Boolean);

  const text = [body, "", ...nameLines, ...links.map((link) => `${link.label}: ${link.url.trim()}`)].join("\n").trim();

  const bodyHtml = escapeHtml(body).replace(/\n/g, "<br>");
  const signatureHtml = [
    ...nameLines.map(escapeHtml),
    links.map((link) => `<a href="${escapeHtml(link.url.trim())}">${link.label}</a>`).join(" · "),
  ]
    .filter(Boolean)
    .join("<br>");
  const pixel = input.pixelUrl
    ? `<img src="${escapeHtml(input.pixelUrl)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px" />`
    : "";
  const html = `<div>${bodyHtml}</div><br><div>${signatureHtml}</div>${pixel}`;

  return { subject, html, text };
}

const DEFAULT_ROLE = "Software Engineer";

/** The most relevant open role from the YC page, else a generic engineering title. */
export function pickRole(jobs: YcJob[] | null | undefined): string {
  const engineering = (jobs ?? []).find((job) => /engineer|developer/i.test(job.title));
  return engineering?.title.replace(/\s*\(.*?\)\s*/g, " ").trim() || DEFAULT_ROLE;
}
