import { companyInitials } from "@/lib/avatar";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: "h-7 w-7 text-[11px]",
  md: "h-9 w-9 text-xs",
  lg: "h-12 w-12 text-sm",
} as const;

/** Neutral initials tile. Company names carry no colour, so colour stays meaningful elsewhere. */
export function CompanyAvatar({ name, size = "md", className }: { name: string; size?: keyof typeof SIZES; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 select-none items-center justify-center rounded-md font-semibold tracking-tight",
        "bg-muted text-muted-foreground ring-1 ring-inset ring-border",
        SIZES[size],
        className,
      )}
    >
      {companyInitials(name)}
    </span>
  );
}
