import { safeExternalHref } from "@/lib/safeUrl";
/** Public job boards SweJobs reads besides JobTech; their jobs say where they came from and link back. */
const PUBLIC_BOARDS: Record<string, string> = {
  arbeitnow: "Arbeitnow",
  nav: "NAV Arbeidsplassen",
  himalayas: "Himalayas",
  hn: "Hacker News: Who is hiring?",
};

export function publicBoardVia(row: {
  source_provider?: string | null;
  source_url?: string | null;
}): { label: string; href?: string } | null {
  const label = PUBLIC_BOARDS[String(row.source_provider ?? "").toLowerCase()];
  if (!label) return null;
  const href = safeExternalHref(row.source_url);
  return href ? { label, href } : { label };
}
