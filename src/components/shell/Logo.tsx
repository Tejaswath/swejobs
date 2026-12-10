import { cn } from "@/lib/utils";

/** Wordmark: "swejobs" in Instrument Serif with one ink-blue full stop. The only decoration in the chrome. */
export function Logo({ className }: { className?: string }) {
  return (
    <span aria-label="SweJobs" role="img" className={cn("select-none font-serif text-[1.625rem] leading-none tracking-[-0.01em] text-foreground", className)}>
      swejobs<span className="text-primary">.</span>
    </span>
  );
}
