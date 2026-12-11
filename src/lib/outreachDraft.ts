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

/**
 * Intro to a consultancy's recruiters. `{one_liner}` carries the whole
 * "why you" sentence (a role, their programme, or an open application), so
 * no parentheses dangle when there is nothing specific to say.
 */
export const CONSULTANCY_TEMPLATE = {
  subject: "Junior developer interested in {company}",
  body: [
    "Hi,",
    "",
    "I'm a junior software engineer in Sweden and I'd like to start my consulting career at {company}. {one_liner}",
    "",
    "My CV and work are linked below. Would you have 15 minutes for a call, or could you point me to the right recruiter?",
    "",
    "Thanks,",
  ].join("\n"),
};

export function consultancyDraftVars(firm: { name: string; pitch?: string }, bestRoleTitle: string | null): DraftVars {
  const oneLiner = bestRoleTitle
    ? `I saw your ${bestRoleTitle} role and would love to be considered for it, or for other junior roles.`
    : firm.pitch
      ? `I'm interested in your junior openings, especially ${firm.pitch}.`
      : "I'm open to junior or graduate consultant roles and would like to send an open application.";
  return { first_name: "", company: firm.name, one_liner: oneLiner, role: bestRoleTitle ?? "junior consultant" };
}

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
  let body = fill(input.body, input.vars).trim();

  const links = [
    { label: "LinkedIn", url: profile.linkedin_url },
    { label: "GitHub", url: profile.github_url },
    { label: "Portfolio", url: profile.portfolio_url },
  ].filter((link) => link.url.trim());
  const nameLines = [profile.full_name, profile.headline].map((line) => line.trim()).filter(Boolean);
  // Say only what's true: no "linked below" without links, and no sign-off left hanging without a name.
  if (!links.length) body = body.replace(/[^.!?\n]*\blinked below\.\s*/gi, "").replace(/[ \t]+\n/g, "\n");
  if (!nameLines.length) body = body.replace(/(Thanks|Best|Cheers|Regards|Best regards|Kind regards),\s*$/i, "$1.");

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
