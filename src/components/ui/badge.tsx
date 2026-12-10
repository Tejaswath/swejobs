import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded-md border px-1.5 text-micro tabular-nums transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground hover:bg-primary/80",
        secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive: "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80",
        outline: "text-foreground",
        /** Level, type, language, source: facts, not signals. */
        neutral: "border-border bg-transparent text-muted-foreground",
        /** Deadline within 2 days, or closed. The only red in lists. */
        danger: "border-danger/30 bg-transparent text-danger",
        /** Top-pick signals: visa sponsorship is the one green in lists. */
        sponsor: "border-success/30 bg-success-soft text-success font-medium",
        pick: "border-primary/25 bg-brand-soft text-primary font-medium",
        /** "Check: may need …": a dashed edge says the pipeline isn't sure. */
        check: "border-dashed border-foreground/35 bg-transparent text-foreground/80",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
