import { AlertTriangle, CalendarClock } from "lucide-react";

import { jobTimingSummary, type DeadlineTone } from "@/lib/jobListDisplay";
import { cn } from "@/lib/utils";

const TIMING_TONE_CLASS: Record<DeadlineTone, string> = {
  urgent: "border-rose-500/40 bg-rose-500/10 text-rose-100",
  soon: "border-orange-500/40 bg-orange-500/10 text-orange-100",
  normal: "border-border/60 bg-muted/40 text-foreground",
  none: "border-border/40 bg-muted/20 text-muted-foreground",
};

export function JobTimingStrip({ deadline, publishedAt }: { deadline?: string | null; publishedAt?: string | null }) {
  const timing = jobTimingSummary(deadline ?? null, publishedAt ?? null);
  return (
    <div className="mt-3 space-y-1.5" data-testid="job-timing-strip">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium",
            TIMING_TONE_CLASS[timing.deadlineTone],
          )}
        >
          <CalendarClock className="h-3.5 w-3.5" />
          {timing.deadlineLabel}
        </span>
        {timing.postedLabel && <span className="text-muted-foreground">{timing.postedLabel}</span>}
      </div>
      {timing.possiblyStale && (
        <p className="flex items-center gap-1.5 text-[11px] text-amber-300/90">
          <AlertTriangle className="h-3 w-3" />
          Open for a while with no deadline. Check the posting is still live before tailoring.
        </p>
      )}
    </div>
  );
}
