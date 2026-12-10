/**
 * "Reach a human": people to contact about a job, and ready-to-send messages.
 * Free sources only: contacts the employer lists in the ad, addresses in the ad text, and
 * LinkedIn people searches the owner opens themselves. Nothing here sends anything.
 */

import { toLocalIsoDate } from "./outreach";

export type ReachContact = {
  name: string;
  title: string | null;
  email: string | null;
  phone: string | null;
  source: "ad" | "text";
};

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** Contacts from a JobTech ad's `application_contacts`. Entries without a name or an email are dropped. */
export function parseJobtechContacts(ad: unknown): ReachContact[] {
  const list = (ad as { application_contacts?: unknown } | null)?.application_contacts;
  if (!Array.isArray(list)) return [];
  const contacts: ReachContact[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const raw = entry as Record<string, unknown>;
    const name = text(raw.name);
    const email = text(raw.email)?.toLowerCase() ?? null;
    if (!name && !email) continue;
    contacts.push({
      name: name ?? (email as string),
      title: text(raw.description) ?? text(raw.contact_type),
      email,
      phone: text(raw.telephone),
      source: "ad",
    });
  }
  return contacts;
}

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const NOT_A_PERSON = /^(no-?reply|do-?not-?reply|donotreply|mailer-daemon)@/i;
const FILE_SUFFIX = /\.(png|jpe?g|gif|svg|webp)$/i;

/** Email addresses written in the ad text, lower-cased and unique. Skips no-reply and image names. */
export function extractEmailsFromText(value: string | null | undefined): string[] {
  const found = new Set<string>();
  for (const match of (value ?? "").matchAll(EMAIL_RE)) {
    const email = match[0].replace(/\.+$/, "").toLowerCase();
    if (NOT_A_PERSON.test(email) || FILE_SUFFIX.test(email)) continue;
    found.add(email);
  }
  return [...found];
}

const LEGAL_SUFFIX = /\s*(\(publ\)|\b(aktiebolag|ab|asa|as|a\/s|aps|oy|oyj|gmbh|ltd|inc|llc|sweden|sverige|nordic)\b\.?)\s*/gi;

/** "Knowit Aktiebolag (publ)" → "Knowit": what people write on their LinkedIn profiles. */
export function companySearchName(company: string): string {
  const cleaned = company.replace(LEGAL_SUFFIX, " ").replace(/\s+/g, " ").trim();
  return cleaned || company.trim();
}

const SEARCHES = [
  { label: "Recruiters", terms: "recruiter OR talent acquisition" },
  { label: "Engineering managers", terms: "engineering manager" },
  { label: "Engineers", terms: "software engineer" },
] as const;

/** LinkedIn's own people search, opened by the owner. Only the company name goes in the URL. */
export function linkedinSearches(company: string): { label: string; url: string }[] {
  const name = companySearchName(company);
  return SEARCHES.map(({ label, terms }) => ({
    label,
    url: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${name} ${terms}`)}`,
  }));
}

export type ReachMessageInput = {
  firstName: string;
  role: string;
  company: string;
  ownerName: string;
  pitch: string;
  /** "Platsbanken ad 123", "Job ID R123", "Ref. X": goes in the email subject so the person can find the role. */
  reference?: string | null;
};

export type ReachMessages = {
  connectNote: string;
  linkedinMessage: string;
  emailSubject: string;
  emailBody: string;
};

/** LinkedIn's limit for a connection request note. */
export const CONNECT_NOTE_LIMIT = 300;

function clip(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function buildReachMessages(input: ReachMessageInput): ReachMessages {
  const first = input.firstName.trim().split(/\s+/)[0] ?? "";
  const hi = first ? `Hi ${first},` : "Hi,";
  const role = input.role.trim() || "the open role";
  const company = companySearchName(input.company);
  const pitch = input.pitch.trim();
  const owner = input.ownerName.trim();

  const noteCore = `${hi} I'm applying for the ${clip(role, 80)} role at ${company}${pitch ? `. ${clip(pitch, 110)}` : ""}. I'd love to connect and put a face to my application.`;
  const connectNote = clip(noteCore, CONNECT_NOTE_LIMIT);

  const linkedinMessage = [
    hi,
    "",
    `I'm applying for the ${role} role at ${company} and wanted to reach out directly.${pitch ? ` ${pitch}.` : ""}`,
    "",
    "I'd be glad to share my CV here or have a quick call if it helps. Thanks for your time!",
    owner ? `\n${owner}` : "",
  ]
    .join("\n")
    .trim();

  const reference = input.reference?.trim();
  const emailSubject = `Application: ${role}${reference ? ` (${reference})` : ""}${owner ? ` – ${owner}` : ""}`;
  const emailBody = [
    hi,
    "",
    `I'm applying for the ${role} role at ${company} through your careers site, and wanted to send my application to a person as well.${pitch ? ` ${pitch}.` : ""}`,
    "",
    "I've attached my CV. I'd be happy to talk whenever suits you.",
    "",
    "Best regards,",
  ].join("\n");

  return { connectNote, linkedinMessage, emailSubject, emailBody };
}

/** The date `workdays` working days after `from` (weekends skipped), as YYYY-MM-DD. */
export function followUpDate(from: Date, workdays = 5): string {
  const date = new Date(from);
  let left = workdays;
  while (left > 0) {
    date.setDate(date.getDate() + 1);
    const day = date.getDay();
    if (day !== 0 && day !== 6) left -= 1;
  }
  return toLocalIsoDate(date);
}

/** Base64 of a file, for the Gmail script to attach (sent in the POST body, never a URL). */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
