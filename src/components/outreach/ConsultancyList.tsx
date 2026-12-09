import { ArrowUpRight, Copy, Mail } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/ui/status-dot";
import type { ConsultancyRow, RankedConsultancyJob } from "@/lib/consultancyRanking";
import { formatDeadlineDisplay, jobDisplayTitle, postedAgeShort } from "@/lib/jobListDisplay";

const TIER_LABEL = { 0: "Graduate", 1: "Junior", 2: null } as const;

function restrictionLabel(item: RankedConsultancyJob): string | null {
  if (item.job.citizenship_required) return "Citizenship required";
  if (item.job.security_clearance_required) return "Clearance required";
  if (item.job.swedish_required) return "Swedish required";
  return null;
}

function JobLine({ item, now }: { item: RankedConsultancyJob; now: Date }) {
  const title = jobDisplayTitle(item.job);
  const meta = [
    TIER_LABEL[item.tier],
    item.job.municipality,
    postedAgeShort(item.job.published_at, now),
    item.closingSoon && item.job.application_deadline ? formatDeadlineDisplay(item.job.application_deadline) : null,
  ].filter(Boolean);
  const restriction = restrictionLabel(item);
  return (
    <Link
      to={`/jobs?selected=${item.job.id}`}
      className="group flex min-w-0 items-baseline gap-2 rounded-md py-1 text-row hover:text-primary"
    >
      <span className={item.restricted ? "truncate text-muted-foreground" : "truncate"}>{title}</span>
      <span className="shrink-0 text-meta font-normal text-muted-foreground">{meta.join(" · ")}</span>
      {restriction ? (
        <Badge variant="neutral" className="shrink-0">
          {restriction}
        </Badge>
      ) : null}
    </Link>
  );
}

function ExternalLinkText({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-0.5 text-meta text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
    >
      {children}
      <ArrowUpRight className="h-3 w-3" aria-hidden />
    </a>
  );
}

function ConsultancyItem({
  row,
  gmailReady,
  drafting,
  onCopyIntro,
  onDraft,
  now,
}: {
  row: ConsultancyRow;
  gmailReady: boolean;
  drafting: boolean;
  onCopyIntro(row: ConsultancyRow): void;
  onDraft(row: ConsultancyRow): void;
  now: Date;
}) {
  const [expanded, setExpanded] = useState(false);
  const { entry, best, jobs, openCount } = row;
  const rest = jobs.slice(1);
  const headingId = `consultancy-${entry.key}`;

  return (
    <li aria-labelledby={headingId} className="grid gap-3 py-5 md:grid-cols-[180px_1fr_auto] md:gap-6">
      <div className="min-w-0">
        <h3 id={headingId} className="text-heading">
          {entry.name}
        </h3>
        <p className="mt-0.5 text-meta text-muted-foreground">
          {openCount > 0 ? `${openCount} open to you` : jobs.length > 0 ? `${jobs.length} with restrictions` : "No listings"}
          {entry.cities?.length ? ` · ${entry.cities.slice(0, 2).join(", ")}` : ""}
        </p>
        {row.contacted ? (
          <p className="mt-1 flex items-center gap-1.5 text-micro text-muted-foreground">
            <StatusDot tone="success" /> Contacted
          </p>
        ) : null}
      </div>

      <div className="min-w-0">
        {best ? (
          <JobLine item={best} now={now} />
        ) : (
          <p className="py-1 text-row font-normal text-muted-foreground">
            No junior roles listed right now. An open application keeps you on their radar.
          </p>
        )}
        {expanded ? rest.map((item) => <JobLine key={item.job.id} item={item} now={now} />) : null}
        {rest.length > 0 && !expanded ? (
          <button
            type="button"
            className="text-meta text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            onClick={() => setExpanded(true)}
          >
            {rest.length} more role{rest.length === 1 ? "" : "s"}
          </button>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {entry.openApplicationUrl ? <ExternalLinkText href={entry.openApplicationUrl}>Open application</ExternalLinkText> : null}
          {entry.programme ? (
            <ExternalLinkText href={entry.programme.url}>
              {entry.programme.name}
              {entry.programme.note ? <span className="ml-1 text-micro">({entry.programme.note})</span> : null}
            </ExternalLinkText>
          ) : null}
          <ExternalLinkText href={entry.careersUrl}>Careers site</ExternalLinkText>
        </div>
      </div>

      <div className="flex items-start gap-1.5 md:justify-end">
        <Button variant="ghost" size="xs" className="text-muted-foreground" onClick={() => onCopyIntro(row)}>
          <Copy /> Copy intro
        </Button>
        {entry.contactEmail && gmailReady ? (
          <Button variant="outline" size="xs" onClick={() => onDraft(row)} disabled={drafting} title={`Draft to ${entry.contactEmail}`}>
            <Mail /> {drafting ? "Drafting…" : "Gmail draft"}
          </Button>
        ) : null}
      </div>
    </li>
  );
}

/** Consultancies as calm rows: best junior role, then the firm's own ways in. */
export function ConsultancyList({
  rows,
  gmailReady,
  draftingKey,
  onCopyIntro,
  onDraft,
  now = new Date(),
}: {
  rows: ConsultancyRow[];
  gmailReady: boolean;
  draftingKey: string | null;
  onCopyIntro(row: ConsultancyRow): void;
  onDraft(row: ConsultancyRow): void;
  now?: Date;
}) {
  return (
    <ul className="divide-y divide-border">
      {rows.map((row) => (
        <ConsultancyItem
          key={row.entry.key}
          row={row}
          gmailReady={gmailReady}
          drafting={draftingKey === row.entry.key}
          onCopyIntro={onCopyIntro}
          onDraft={onDraft}
          now={now}
        />
      ))}
    </ul>
  );
}
