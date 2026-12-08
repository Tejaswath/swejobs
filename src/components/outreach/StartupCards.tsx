import { ArrowUpRight, Check, Eye, Linkedin, Loader2, MoreHorizontal, Pencil, Plus, Users, X } from "lucide-react";
import { useState } from "react";

import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { OutreachRow, OutreachStatus } from "@/hooks/useStartups";
import { visibleOpens } from "@/lib/opens";
import { shortBatch, type Startup } from "@/lib/startups";
import { cn } from "@/lib/utils";

function Score({ value }: { value: number }) {
  return (
    <span
      aria-label={`Fit score ${value} of 10`}
      title="Fit score"
      className={cn(
        "shrink-0 text-lg font-semibold tabular-nums",
        value >= 7 ? "text-primary" : value >= 4 ? "text-foreground" : "text-muted-foreground",
      )}
    >
      {value}
    </span>
  );
}

function IconLink({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <Button asChild variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground">
      <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
        {children}
      </a>
    </Button>
  );
}

function Meta({ batch, teamSize, place }: { batch: string; teamSize: number | null; place: string }) {
  const parts = [shortBatch(batch), place.split(";")[0]?.trim()].filter(Boolean);
  return (
    <p className="flex min-w-0 items-center gap-2 truncate text-xs text-muted-foreground">
      <span className="truncate">{parts.join(" · ")}</span>
      {teamSize != null ? (
        <span className="inline-flex shrink-0 items-center gap-0.5" title="Team size">
          <Users className="h-3 w-3" aria-hidden />
          {teamSize}
        </span>
      ) : null}
    </p>
  );
}

export function DiscoverCard({
  startup,
  score,
  onQueue,
  onSkip,
  queuing,
}: {
  startup: Startup;
  score: number;
  onQueue: () => void;
  onSkip: () => void;
  queuing: boolean;
}) {
  return (
    <li className="group flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-card transition-shadow hover:shadow-raised">
      <div className="flex items-start gap-3">
        <CompanyAvatar name={startup.name} size="md" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium">{startup.name}</h3>
          <Meta batch={startup.batch} teamSize={startup.team_size} place={startup.locations} />
        </div>
        <Score value={score} />
      </div>
      {startup.one_liner ? <p className="line-clamp-1 text-sm text-muted-foreground">{startup.one_liner}</p> : null}
      <div className="flex items-center gap-1">
        <Button size="sm" onClick={onQueue} disabled={queuing} aria-label={`Queue ${startup.name}`}>
          {queuing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Queue
        </Button>
        <Button size="sm" variant="ghost" onClick={onSkip} aria-label={`Skip ${startup.name}`} title="Skip">
          <X className="h-3.5 w-3.5" />
        </Button>
        <span className="ml-auto flex items-center">
          <IconLink href={`https://www.ycombinator.com/companies/${startup.slug}`} label={`${startup.name} on YC`}>
            <span className="text-[11px] font-semibold">YC</span>
          </IconLink>
          {startup.website ? (
            <IconLink href={startup.website} label={`${startup.name} website`}>
              <ArrowUpRight className="h-4 w-4" />
            </IconLink>
          ) : null}
        </span>
      </div>
    </li>
  );
}

const CONFIDENCE_DOT: Record<string, string> = {
  high: "bg-success",
  medium: "bg-warning",
  low: "bg-muted-foreground/40",
};

function daysAgo(value: string | null): string {
  if (!value) return "";
  const days = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 86_400_000));
  return days === 0 ? "today" : `${days}d ago`;
}

export function OutreachCard({
  row,
  onSave,
  onStatus,
  onRemove,
  extraAction,
}: {
  row: OutreachRow;
  onSave: (founder: string, email: string) => void;
  onStatus: (status: OutreachStatus) => void;
  onRemove: () => void;
  /** Phase 3 adds "Open draft" / "Open in Gmail" here. */
  extraAction?: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [founder, setFounder] = useState(row.founder_name);
  const [email, setEmail] = useState(row.email);
  const who = row.founder_name || "founder";
  const opens = visibleOpens(row.open_events, row.sent_at);

  const statusNote =
    row.status === "replied"
      ? `Replied ${daysAgo(row.replied_at)}`
      : row.status === "sent"
        ? `Sent ${daysAgo(row.sent_at)}`
        : row.status === "drafted"
          ? "Draft in Gmail"
          : "";

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center gap-3">
        <CompanyAvatar name={row.company_name || "?"} size="sm" />
        <h3 className="min-w-0 flex-1 truncate font-medium">{row.company_name}</h3>
        {opens > 0 ? (
          <span className="inline-flex shrink-0 items-center gap-0.5 text-xs text-primary" aria-label={`Opened about ${opens} times`} title="Approximate opens (images can be blocked or cached)">
            <Eye className="h-3.5 w-3.5" aria-hidden />
            {opens}
          </span>
        ) : null}
        {statusNote ? (
          <span className={cn("shrink-0 text-xs", row.status === "replied" ? "text-success" : "text-muted-foreground")}>{statusNote}</span>
        ) : null}
        <Score value={row.score} />
      </div>

      {editing ? (
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            onSave(founder, email);
            setEditing(false);
          }}
        >
          <Input value={founder} onChange={(event) => setFounder(event.target.value)} placeholder="Founder name" aria-label="Founder name" className="h-8 sm:w-44" />
          <Input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@company.com" type="email" aria-label="Email" className="h-8 flex-1 font-mono text-xs" />
          <Button type="submit" size="sm" className="h-8" aria-label="Save contact">
            <Check className="h-3.5 w-3.5" />
          </Button>
        </form>
      ) : (
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="truncate font-medium">{row.founder_name || "—"}</span>
          {row.founder_title ? <span className="hidden truncate text-xs text-muted-foreground sm:inline">{row.founder_title}</span> : null}
          {row.email ? (
            <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs text-muted-foreground">
              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", CONFIDENCE_DOT[row.email_confidence] ?? CONFIDENCE_DOT.low)} title={`Email confidence: ${row.email_confidence}`} />
              <span className="truncate">{row.email}</span>
            </span>
          ) : null}
        </div>
      )}

      <div className="flex items-center gap-1">
        {extraAction}
        {row.status === "queued" && !editing ? (
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)} aria-label={`Edit email for ${who}`} title="Edit">
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        ) : null}
        <span className="ml-auto flex items-center">
          {row.linkedin_url ? (
            <IconLink href={row.linkedin_url} label={`${who} on LinkedIn`}>
              <Linkedin className="h-4 w-4" />
            </IconLink>
          ) : null}
          {row.company_website ? (
            <IconLink href={row.company_website} label={`${row.company_name} website`}>
              <ArrowUpRight className="h-4 w-4" />
            </IconLink>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" aria-label={`More for ${who}`}>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {row.status !== "queued" ? <DropdownMenuItem onSelect={() => onStatus("queued")}>Move to queue</DropdownMenuItem> : null}
              {row.status !== "sent" && row.status !== "replied" ? <DropdownMenuItem onSelect={() => onStatus("sent")}>Mark sent</DropdownMenuItem> : null}
              {row.status !== "replied" ? <DropdownMenuItem onSelect={() => onStatus("replied")}>Mark replied</DropdownMenuItem> : null}
              <DropdownMenuItem onSelect={() => onStatus("not_interested")}>Not interested</DropdownMenuItem>
              <DropdownMenuItem onSelect={onRemove} className="text-destructive">
                Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      </div>
    </li>
  );
}
