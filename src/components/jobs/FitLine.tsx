import type { FitSummary } from "@/lib/fitSummary";
import { cn } from "@/lib/utils";

const TONE: Record<FitSummary["tone"], string> = {
  good: "text-success",
  maybe: "text-foreground",
  stretch: "text-warning",
};

/** "Good fit: title matches · 3 of your skills · visa sponsor. Missing: playwright, ci." in one line. */
export function FitLine({ summary, className }: { summary: FitSummary; className?: string }) {
  return (
    <p data-testid="fit-line" className={cn("text-meta text-muted-foreground", className)}>
      <span className={cn("font-medium", TONE[summary.tone])}>{summary.label}</span>
      {summary.reasons.length ? `: ${summary.reasons.join(" · ")}.` : "."}
      {summary.missing.length ? (
        <>
          {" Missing: "}
          <span className="font-mono text-foreground/80">{summary.missing.join(", ")}</span>.
        </>
      ) : null}
    </p>
  );
}
