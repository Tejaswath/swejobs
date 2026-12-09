import { cn } from "@/lib/utils";

export type StatusTone = "muted" | "primary" | "warning" | "success" | "danger" | "border";

const TONES: Record<StatusTone, string> = {
  muted: "bg-muted-foreground",
  primary: "bg-primary",
  warning: "bg-warning",
  success: "bg-success",
  danger: "bg-danger",
  border: "bg-border",
};

/** 6px dot that carries status on a neutral badge or before a title. */
export function StatusDot({ tone, className, label }: { tone: StatusTone; className?: string; label?: string }) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("inline-block size-1.5 shrink-0 rounded-full", TONES[tone], className)}
    />
  );
}
