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
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {facts.map((fact) => (
          <div
            key={fact.key}
            className={cn("relative rounded-lg border px-3 py-2.5", fact.key === "deadline" && "col-span-2 lg:col-span-1", fact.className ?? "border-border bg-muted/40")}
          >
            <dt className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-wide text-muted-foreground">
              <fact.icon className="h-3 w-3" />
              {fact.label}
            </dt>
            <dd className={cn("mt-1 text-sm font-medium leading-snug", fact.valueClassName ?? "text-foreground")}>{fact.value}</dd>
            {fact.key === "deadline" && calendarEvent ? <AddToCalendar event={calendarEvent} /> : null}
          </div>
        ))}
      </dl>
      {timing.possiblyStale && (
        <p className="flex items-center gap-1.5 text-xs text-warning">
          <AlertTriangle className="h-3.5 w-3.5" />
          Open for a while with no deadline. Check the posting is still live before tailoring.
        </p>
      )}
    </div>
  );
}

function AddToCalendar({ event }: { event: DeadlineEvent }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Add deadline to calendar (optional)"
        title="Add to calendar"
        className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground opacity-60 hover:bg-accent hover:text-foreground hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CalendarPlus className="h-4 w-4" />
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
