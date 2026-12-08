import type { CSSProperties } from "react";

import { avatarHue, companyInitials } from "@/lib/avatar";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: "h-7 w-7 rounded-md text-[11px]",
  md: "h-9 w-9 rounded-lg text-xs",
  lg: "h-12 w-12 rounded-xl text-sm",
} as const;

/** Initials on a soft tile whose hue is derived from the company name; tuned for both themes. */
export function CompanyAvatar({ name, size = "md", className }: { name: string; size?: keyof typeof SIZES; className?: string }) {
  const style = { "--avatar-h": avatarHue(name) } as CSSProperties;
  return (
    <span
      aria-hidden
      style={style}
      className={cn(
        "flex shrink-0 select-none items-center justify-center font-semibold tracking-tight",
        "bg-[hsl(var(--avatar-h)_70%_94%)] text-[hsl(var(--avatar-h)_55%_32%)]",
        "dark:bg-[hsl(var(--avatar-h)_30%_19%)] dark:text-[hsl(var(--avatar-h)_70%_78%)]",
        SIZES[size],
        className,
      )}
    >
      {companyInitials(name)}
    </span>
  );
}
