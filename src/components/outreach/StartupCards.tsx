import { ArrowUpRight, Check, Eye, Linkedin, Loader2, Mail, MoreHorizontal, Pencil, Send, X } from "lucide-react";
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
import type { FreshRole } from "@/lib/freshRoles";
import { postedAgeShort } from "@/lib/jobListDisplay";
import { cn } from "@/lib/utils";
import { safeExternalHref } from "@/lib/safeUrl";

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

function IconLink({ href: raw, label, children }: { href: string | null | undefined; label: string; children: React.ReactNode }) {
  const href = safeExternalHref(raw);
  if (!href) return null;
  return (
    <Button asChild variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground">
      <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
        {children}
      </a>
    </Button>
  );
}


/** A link to a site's front page (no path), which is the company, not a posting to apply to. */
function isHomepage(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (parsed.pathname === "/" || parsed.pathname === "") && !parsed.search && !parsed.hash;
  } catch {
    return false;
  }
}

/** One fresh role, role first: what they're hiring for, who, where, how long ago, and what you can do. */
export function FreshRoleRow({
  role,
  onReachOut,
  onSkip,
  reaching,
  canReachOut,
}: {
  role: FreshRole;
  onReachOut: () => void;
  onSkip: () => void;
  reaching: boolean;
  canReachOut: boolean;
}) {
  const age = postedAgeShort(new Date(role.postedAt).toISOString());
  const meta = [role.company, role.batch ? `YC ${role.batch}` : null, role.location].filter(Boolean).join(" · ");
  return (
    <li className="group flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border/60 px-4 py-3 transition-colors last:border-0 hover:bg-accent/40 sm:flex-nowrap">
      <CompanyAvatar name={role.company} />
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-semibold">{role.role || role.company}</h3>
        <p className="truncate text-[13px] text-muted-foreground">{meta}</p>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {role.email ? (
          <span title={`Email in the post: ${role.email}`} aria-label="Contact email in the post" className="text-success">
            <Mail className="h-3.5 w-3.5" />
          </span>
        ) : null}
        <a
          href={role.discussUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Posted on Hacker News"
          className="w-9 text-right font-mono text-micro text-muted-foreground hover:underline"
        >
          {age}
        </a>
        <div className="flex items-center gap-0.5 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
        {safeExternalHref(role.url) ? (
          <Button asChild size="sm" variant="ghost" className="h-8">
            {isHomepage(role.url) ? (
              <a href={role.url} target="_blank" rel="noopener noreferrer" aria-label={`Visit ${role.company}'s website`}>
                Visit company <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            ) : (
              <a href={role.url} target="_blank" rel="noopener noreferrer" aria-label={`Apply to ${role.company}`}>
                Apply <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            )}
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" className="h-8 text-primary hover:text-primary" onClick={onReachOut} disabled={reaching || !canReachOut} aria-label={`Reach out to ${role.company}`}>
          {reaching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          Reach out
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8 text-muted-foreground"
          onClick={onSkip}
          aria-label={`Skip ${role.company}`}
          title="Skip"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
        </div>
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
          <Button type="submit" size="sm" variant="outline" className="h-8" aria-label="Save contact">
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
