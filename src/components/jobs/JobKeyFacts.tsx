import { AlertTriangle } from "lucide-react";

import { jobTimingSummary, postedAgeShort, freshnessGroup } from "@/lib/jobListDisplay";
import { cn } from "@/lib/utils";
import { safeExternalHref } from "@/lib/safeUrl";

function shortDay(iso: string): string {
  const day = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return Number.isNaN(day.getTime()) ? iso : day.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

type Fact = { key: string; label: string; value: string; className?: string; title?: string; href?: string };

/** The facts a junior scans before reading: when, where, language, level, type, and the stack. */
export function JobKeyFacts({
  deadline,
  publishedAt,
  location,
  remote,
  language,
  experience,
  employmentType,
  visa,
  via,
  stack,
  deadlineAction,
  listedDeadline,
}: {
  deadline?: string | null;
  publishedAt?: string | null;
  location?: string | null;
  remote?: boolean | null;
  language?: string | null;
  experience?: string | null;
  employmentType?: string | null;
  /** The visa badge's label and why; only shown when known. */
  visa?: { label: string | null; reason: string | null; sourceUrl?: string } | null;
  /** The public board (Arbeitnow, NAV) a job came from, linked back to its ad. */
  via?: { label: string; href?: string } | null;
  stack: string[];
  /** Optional control next to the deadline value, e.g. add-to-calendar. */
  deadlineAction?: React.ReactNode;
  /** The job board's later date when the ad itself states an earlier deadline. */
  listedDeadline?: string | null;
}) {
  const timing = jobTimingSummary(deadline ?? null, publishedAt ?? null);
  const posted = timing.postedLabel?.replace(/^Posted /, "");
  // Under a day old, the hours say more than "today" (e.g. "3h ago").
  const age = publishedAt && freshnessGroup(publishedAt) === "today" ? postedAgeShort(publishedAt) : null;
  const where = [remote ? "Remote" : null, location?.trim() || null].filter(Boolean).join(" · ");

  const facts: Fact[] = [
    {
      key: "deadline",
      label: "Deadline",
      value: timing.deadlineLabel.replace(/^Apply by /, ""),
      className: timing.deadlineTone === "urgent" ? "text-danger" : timing.deadlineTone === "none" ? "text-muted-foreground" : undefined,
    },
  ];
  if (posted) facts.push({ key: "posted", label: "Posted", value: age?.endsWith("h") ? `${age} ago` : posted });
  if (where) facts.push({ key: "where", label: "Where", value: where });
  if (language) facts.push({ key: "language", label: "Language", value: language });
  if (experience) facts.push({ key: "experience", label: "Experience", value: experience });
  if (employmentType) facts.push({ key: "type", label: "Type", value: employmentType });
  if (via) facts.push({ key: "via", label: "Via", value: via.label, href: safeExternalHref(via.href) ?? undefined });
  if (visa?.label) facts.push({ key: "visa", label: "Visa", value: visa.label, title: visa.reason ?? undefined, href: safeExternalHref(visa.sourceUrl) ?? undefined });

  return (
    <div className="space-y-4">
      <dl role="list" aria-label="Key facts" className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
        {facts.map((fact) => (
          <div role="listitem" key={fact.key} className="min-w-0">
            <dt className="text-micro text-muted-foreground">{fact.label}</dt>
            <dd
              data-testid={`fact-${fact.key}`}
              className={cn("mt-0.5 flex items-center gap-1 text-sm font-medium tabular-nums", fact.className)}
            >
              {fact.href ? (
                <a href={fact.href} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate underline-offset-2 hover:underline" title={fact.title ?? fact.value}>
                  {fact.value}
                </a>
              ) : (
                <span className="min-w-0 truncate" title={fact.title ?? fact.value}>
                  {fact.value}
                </span>
              )}
              {fact.key === "deadline" ? deadlineAction : null}
            </dd>
          </div>
        ))}
      </dl>
      {listedDeadline && deadline ? (
        <p role="note" className="text-meta text-warning">
          The ad says applications close {shortDay(deadline)}; the job board lists {shortDay(listedDeadline)}. This uses the ad's date.
        </p>
      ) : null}
      {stack.length > 0 ? (
        <ul aria-label="Stack" className="flex flex-wrap gap-1.5">
          {stack.slice(0, 10).map((item) => (
            <li key={item} className="inline-flex h-6 items-center rounded-md bg-muted px-2 font-mono text-xs text-foreground/80">
              {item}
            </li>
          ))}
        </ul>
      ) : null}
      {timing.possiblyStale ? (
        <p className="flex items-center gap-1.5 text-meta text-warning">
          <AlertTriangle className="h-3.5 w-3.5" />
          Old posting. Check it's still open.
        </p>
      ) : null}
    </div>
  );
}
