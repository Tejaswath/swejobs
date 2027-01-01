import { ArrowUpRight, Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusDot } from "@/components/ui/status-dot";
import { buildDoorMessages, doorMonth, doorName, type DoorRow } from "@/lib/openDoors";
import { linkedinSearches } from "@/lib/reachHuman";

export type DoorProfile = { ownerName: string; headline: string; link: string };
export type DoorMessageSent = { row: DoorRow; person: string; message: string };

const linkClass = "inline-flex items-center gap-0.5 text-meta text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";

function DoorItem({
  row, profile, open, saving, onToggle, onCopy, onSent,
}: {
  row: DoorRow;
  profile: DoorProfile;
  open: boolean;
  saving: boolean;
  onToggle(): void;
  onCopy(text: string): Promise<boolean>;
  onSent(sent: DoorMessageSent): void;
}) {
  const [person, setPerson] = useState("");
  const [copied, setCopied] = useState<"note" | "message" | null>(null);
  const { door, matched, state } = row;
  const name = doorName(door);
  const now = new Date();
  const messages = buildDoorMessages({ door, firstName: person, ...profile, now });
  const headingId = `door-${row.key}`;

  const copy = async (kind: "note" | "message") => {
    if (await onCopy(kind === "note" ? messages.connectNote : messages.linkedinMessage)) setCopied(kind);
  };

  return (
    <li aria-labelledby={headingId} className="py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 id={headingId} className="flex flex-wrap items-center gap-x-2 text-row font-medium">
            {name}
            {state !== "new" ? (
              <span className="inline-flex items-center gap-1.5 text-micro font-normal text-muted-foreground">
                <StatusDot tone={state === "contacted" ? "success" : "muted"} /> {state === "contacted" ? "You wrote to them" : "You applied here"}
              </span>
            ) : null}
          </h3>
          <p className="mt-0.5 text-meta text-muted-foreground">
            {door.roles === 1 ? "1 junior role" : `${door.roles} junior roles`}, last in {doorMonth(door.last, now)}
            {door.cities.length ? ` · ${door.cities.slice(0, 2).join(", ")}` : ""}
          </p>
          <p className="mt-0.5 truncate text-meta text-muted-foreground">{door.titles.slice(0, 2).join(" · ")}</p>
          {matched.length > 0 ? <p className="mt-0.5 text-meta text-success">On your CV: {matched.slice(0, 5).join(", ")}</p> : null}
        </div>
        <Button variant={open ? "ghost" : "outline"} size="sm" aria-expanded={open} aria-controls={`${headingId}-write`} onClick={onToggle}>
          {open ? "Close" : "Write to them"}
        </Button>
      </div>

      {open ? (
        <div id={`${headingId}-write`} className="mt-4 space-y-4 rounded-lg border border-border p-4">
          <div>
            <p className="text-meta font-medium">1. Find the right person</p>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {linkedinSearches(door.name).map((search) => (
                <a key={search.label} href={search.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  {search.label} <ArrowUpRight className="h-3 w-3" aria-hidden />
                </a>
              ))}
              <Link to={`/jobs?q=${encodeURIComponent(name)}`} className={linkClass}>
                Open roles in SweJobs
              </Link>
            </div>
            <Input value={person} onChange={(event) => setPerson(event.target.value)} placeholder="Their name" aria-label={`Name of the person at ${name}`} className="mt-2 h-8 max-w-xs text-sm" />
          </div>
          <div>
            <p className="text-meta font-medium">2. Send it on LinkedIn</p>
            <p className="mt-1 whitespace-pre-line rounded-md bg-muted/60 p-3 text-meta text-muted-foreground">{messages.linkedinMessage}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" className="gap-1" onClick={() => void copy("note")}>
                {copied === "note" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} Copy connection note
              </Button>
              <Button size="sm" variant="outline" className="gap-1" onClick={() => void copy("message")}>
                {copied === "message" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} Copy message
              </Button>
            </div>
          </div>
          <div>
            <p className="text-meta font-medium">3. Keep track</p>
            <Button
              size="sm"
              className="mt-2"
              disabled={saving}
              onClick={() => onSent({ row, person: person.trim(), message: copied === "note" ? messages.connectNote : messages.linkedinMessage })}
            >
              I wrote to them
            </Button>
            <p className="mt-1 text-micro text-muted-foreground">Adds them to People and reminds you in 5 working days.</p>
          </div>
        </div>
      ) : null}
    </li>
  );
}

const FIRST = 25;

export function OpenDoorList({
  rows, profile, saving, initialOpen = null, onCopy, onSent,
}: {
  rows: DoorRow[];
  profile: DoorProfile;
  saving: boolean;
  initialOpen?: string | null;
  onCopy(text: string): Promise<boolean>;
  onSent(sent: DoorMessageSent): void;
}) {
  const [openKey, setOpenKey] = useState<string | null>(initialOpen);
  const [all, setAll] = useState(false);
  // Coming from Today: go straight to that employer.
  useEffect(() => {
    if (initialOpen) document.getElementById(`door-${initialOpen}`)?.scrollIntoView?.({ block: "center" });
  }, [initialOpen]);
  // A link from Today may point below the first rows.
  const shown = all ? rows : rows.filter((row, index) => index < FIRST || row.key === initialOpen);
  return (
    <>
      <ul className="divide-y divide-border border-y border-border" aria-label="Employers who hire juniors in English">
        {shown.map((row) => (
          <DoorItem
            key={row.key}
            row={row}
            profile={profile}
            open={openKey === row.key}
            saving={saving}
            onToggle={() => setOpenKey((current) => (current === row.key ? null : row.key))}
            onCopy={onCopy}
            onSent={onSent}
          />
        ))}
      </ul>
      {shown.length < rows.length ? (
        <Button variant="ghost" size="sm" className="mt-3" onClick={() => setAll(true)}>
          Show all {rows.length}
        </Button>
      ) : null}
    </>
  );
}
