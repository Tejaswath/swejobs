/** Best-guess founder email from name + company domain, checked with a public DNS lookup. No paid APIs. */

export type EmailConfidence = "high" | "medium" | "low";

export function domainFromWebsite(url: string): string {
  let value = url.trim().toLowerCase();
  if (!value) return "";
  value = value.replace(/^[a-z]+:\/\//, "");
  const host = value.split(/[/?#]/, 1)[0].split(":", 1)[0];
  return host.startsWith("www.") ? host.slice(4) : host;
}

function nameParts(fullName: string): string[] {
  return fullName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/\s+/)
    .map((part) => part.replace(/[^a-z]/g, ""))
    .filter(Boolean);
}

/** Common patterns, most likely first: first@, first.last@, firstlast@, f.last@, flast@. */
export function emailCandidates(fullName: string, domain: string): string[] {
  const parts = nameParts(fullName);
  if (!domain || parts.length === 0) return [];
  const first = parts[0];
  if (parts.length === 1) return [`${first}@${domain}`];
  const last = parts[parts.length - 1];
  return [`${first}`, `${first}.${last}`, `${first}${last}`, `${first[0]}.${last}`, `${first[0]}${last}`].map(
    (local) => `${local}@${domain}`,
  );
}

export function guessEmail(input: {
  fullName: string;
  domain: string;
  teamSize: number | null;
  hasMx: boolean;
}): { email: string; confidence: EmailConfidence } {
  const email = emailCandidates(input.fullName, input.domain)[0] ?? "";
  if (!email || !input.hasMx) return { email, confidence: "low" };
  return { email, confidence: input.teamSize != null && input.teamSize <= 10 ? "high" : "medium" };
}

/** True when the domain has a mail server (MX record), via Google's public DNS-over-HTTPS. */
export async function hasMx(domain: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  if (!domain) return false;
  try {
    const response = await fetchImpl(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=MX`);
    if (!response.ok) return false;
    const body = (await response.json()) as { Status?: number; Answer?: Array<{ type?: number }> };
    return body.Status === 0 && (body.Answer ?? []).some((answer) => answer.type === 15);
  } catch {
    return false;
  }
}

/**
 * Guesses for several founders of one company. Two founders with the same first name would collide on
 * first@domain, so the second gets the next unused pattern, at most medium confidence.
 */
export function guessFounderEmails(
  names: string[],
  company: { domain: string; teamSize: number | null; hasMx: boolean },
): Array<{ email: string; confidence: EmailConfidence }> {
  const used = new Set<string>();
  return names.map((fullName) => {
    const guess = guessEmail({ fullName, ...company });
    if (!guess.email || !used.has(guess.email)) {
      if (guess.email) used.add(guess.email);
      return guess;
    }
    const next = emailCandidates(fullName, company.domain).find((email) => !used.has(email)) ?? "";
    if (next) used.add(next);
    return { email: next, confidence: next && guess.confidence !== "low" ? "medium" : "low" };
  });
}
