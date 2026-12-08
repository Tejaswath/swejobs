import { AlertTriangle, CalendarClock, Clock, Globe2, MapPin } from "lucide-react";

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
}: {
  deadline?: string | null;
  publishedAt?: string | null;
  location?: string | null;
  language?: string | null;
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

  return (
    <div className="space-y-2" data-testid="job-timing-strip">
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {facts.map((fact) => (
          <div
            key={fact.key}
            className={cn("rounded-lg border px-3 py-2.5", fact.key === "deadline" && "col-span-2 lg:col-span-1", fact.className ?? "border-border bg-muted/40")}
          >
            <dt className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-wide text-muted-foreground">
              <fact.icon className="h-3 w-3" />
              {fact.label}
            </dt>
            <dd className={cn("mt-1 text-sm font-medium leading-snug", fact.valueClassName ?? "text-foreground")}>{fact.value}</dd>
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
