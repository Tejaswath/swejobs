import { NavLink } from "react-router";

import { cn } from "@/lib/utils";

const SEGMENTS = [
  { to: "/outreach", label: "Startups", end: true },
  { to: "/outreach/employers", label: "Hired juniors", end: false },
  { to: "/outreach/consultancies", label: "Consultancies", end: false },
];

/** Startups | Hired juniors | Consultancies, as real links so each view has its own URL. */
export function OutreachSegments() {
  return (
    <nav aria-label="Outreach views" className="inline-flex rounded-md border border-border p-0.5">
      {SEGMENTS.map((segment) => (
        <NavLink
          key={segment.to}
          to={segment.to}
          end={segment.end}
          className={({ isActive }) =>
            cn(
              "rounded-[5px] px-3 py-1 text-meta transition-colors",
              isActive ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
            )
          }
        >
          {segment.label}
        </NavLink>
      ))}
    </nav>
  );
}
