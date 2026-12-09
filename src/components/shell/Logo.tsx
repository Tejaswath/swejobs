import { cn } from "@/lib/utils";

/** SweJobs mark: a tile with a rising path. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("h-8 w-8", className)}>
      <rect width="32" height="32" rx="8" className="fill-foreground" />
      <path
        d="M8 21.5 13.5 16l3.5 3.5L24 12.5"
        fill="none"
        className="stroke-background"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight text-foreground">SweJobs</span>
    </span>
  );
}
