import { AlertTriangle, CalendarClock, CalendarPlus, Clock, Globe2, MapPin } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { downloadIcs, googleCalendarUrl, type DeadlineEvent } from "@/lib/calendar";
import { jobTimingSummary, type DeadlineTone } from "@/lib/jobListDisplay";
import { cn } from "@/lib/utils";

const DEADLINE_TONE_CLASS: Record<DeadlineTone, string> = {
  urgent: "border-danger/30 bg-danger-soft",
  soon: "border-warning/30 bg-warning-soft",
  normal: "border-border bg-muted/40",
  none: "border-border bg-muted/40",
};

const DEADLINE_TEXT_CLASS: Record<DeadlineTone, string> = {
  urgent: "text-danger",
  soon: "text-warning",
  normal: "text-foreground",
  none: "text-muted-foreground",
};

type Fact = { key: string; icon: typeof Clock; label: string; value: string; className?: string; valueClassName?: string };

/** Key facts at the top of a job: when it closes, when it was posted, where, and in which language. */
export function JobTimingStrip({
  deadline,
  publishedAt,
  location,
  language,
  calendar,
}: {
  deadline?: string | null;
  publishedAt?: string | null;
  location?: string | null;
  language?: string | null;
  /** When set and the deadline is still ahead, offers to add it to a calendar. */
  calendar?: { title: string; url?: string | null; uid: string };
}) {
  const timing = jobTimingSummary(deadline ?? null, publishedAt ?? null);
  const facts: Fact[] = [
    {
      key: "deadline",
      icon: CalendarClock,
      label: "Deadline",
      value: timing.deadlineLabel,
      className: DEADLINE_TONE_CLASS[timing.deadlineTone],
      valueClassName: DEADLINE_TEXT_CLASS[timing.deadlineTone],
    },
  ];
  if (timing.postedLabel) facts.push({ key: "posted", icon: Clock, label: "Posted", value: timing.postedLabel.replace(/^Posted /, "") });
  if (location) facts.push({ key: "location", icon: MapPin, label: "Location", value: location });
  if (language) facts.push({ key: "language", icon: Globe2, label: "Language", value: language });

  const today = new Date().toLocaleDateString("sv-SE");
  const calendarEvent: DeadlineEvent | null =
    calendar && deadline && deadline.slice(0, 10) >= today
      ? {
          title: `Deadline: ${calendar.title}`,
          date: deadline.slice(0, 10),
          details: "Application deadline, saved from SweJobs.",
          url: calendar.url,
          uid: calendar.uid,
        }
      : null;

  return (
    <div className="space-y-2" data-testid="job-timing-strip">
      <dl className="flex flex-wrap items-center gap-1.5">
        {facts.map((fact) => (
          <div
            key={fact.key}
            title={fact.label}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs",
              fact.className ?? "border-border bg-muted/40",
            )}
          >
            <dt className="text-muted-foreground">
              <fact.icon className="h-3.5 w-3.5" aria-hidden />
              <span className="sr-only">{fact.label}</span>
            </dt>
            <dd className={cn("font-medium", fact.valueClassName ?? "text-foreground")}>{fact.value}</dd>
            {fact.key === "deadline" && calendarEvent ? <AddToCalendar event={calendarEvent} /> : null}
          </div>
        ))}
      </dl>
      {timing.possiblyStale && (
        <p className="flex items-center gap-1.5 text-xs text-warning">
          <AlertTriangle className="h-3.5 w-3.5" />
          Old posting. Check it's still open.
        </p>
      )}
    </div>
  );
}

export function AddToCalendar({ event }: { event: DeadlineEvent }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Add deadline to calendar (optional)"
        title="Add to calendar"
        className="-mr-1 rounded-full p-0.5 text-muted-foreground opacity-70 hover:bg-accent hover:text-foreground hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CalendarPlus className="h-3.5 w-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        <DropdownMenuItem asChild>
          <a href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer">
            Google Calendar
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => downloadIcs(event, `deadline-${event.uid}.ics`)}>
          Apple or Outlook (.ics)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
