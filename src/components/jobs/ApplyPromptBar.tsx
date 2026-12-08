import { CheckCircle2, Clock, ThumbsDown, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { PendingApply } from "@/lib/applyPrompt";

type ApplyPromptBarProps = {
  pending: PendingApply;
  busy?: boolean;
  onApplied(): void;
  onNotForMe(): void;
  onLater(): void;
  onDismiss(): void;
};

/** Asked once when the user returns from a posting, so applying is logged without remembering to click "I applied". */
export function ApplyPromptBar({ pending, busy = false, onApplied, onNotForMe, onLater, onDismiss }: ApplyPromptBarProps) {
  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Did you apply?"
      className="fixed inset-x-3 bottom-4 z-50 mx-auto max-w-xl rounded-xl border border-border/60 bg-card/95 p-3 shadow-2xl backdrop-blur sm:inset-x-auto sm:left-1/2 sm:w-[36rem] sm:-translate-x-1/2"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm leading-snug">
          Did you apply to <span className="font-medium">{pending.title}</span>
          {pending.company ? (
            <>
              {" "}at <span className="font-medium">{pending.company}</span>
            </>
          ) : null}
          ?
        </p>
        <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" aria-label="Dismiss" onClick={onDismiss}>
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button size="sm" className="h-8 gap-1.5 bg-emerald-600 text-xs hover:bg-emerald-600/90" disabled={busy} onClick={onApplied}>
          <CheckCircle2 className="h-3.5 w-3.5" /> Yes, I applied
        </Button>
        <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" disabled={busy} onClick={onNotForMe}>
          <ThumbsDown className="h-3.5 w-3.5" /> Not for me
        </Button>
        <Button size="sm" variant="ghost" className="h-8 gap-1.5 text-xs" disabled={busy} onClick={onLater}>
          <Clock className="h-3.5 w-3.5" /> Later
        </Button>
      </div>
    </div>
  );
}
