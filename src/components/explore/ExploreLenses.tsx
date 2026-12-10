import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";

export type ExploreLensId = "for_you" | "graduate" | "startups" | "elsewhere";
type JobLens = "broad" | "graduate_trainee";

const LENSES: Array<{ id: ExploreLensId; label: string; to: string; jobLens?: JobLens; needsAccount?: boolean }> = [
  { id: "for_you", label: "For you", to: "/jobs", jobLens: "broad" },
  { id: "graduate", label: "Graduate", to: "/jobs?lens=graduate", jobLens: "graduate_trainee" },
  { id: "startups", label: "Startups", to: "/outreach", needsAccount: true },
  { id: "elsewhere", label: "Elsewhere", to: "/portals" },
];

const itemClass = (active: boolean) =>
  cn(
    "rounded-[5px] px-3 py-1 text-meta transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
  );

/**
 * Explore's lenses: roles for you, graduate roles, startups to reach out to, and other job boards.
 * On Explore itself the role lenses switch in place (onJobLens), so the search and filters stay.
 */
export function ExploreLenses({
  current,
  signedIn,
  onJobLens,
}: {
  /** null: none lit (an old High Signal link). */
  current: ExploreLensId | null;
  signedIn: boolean;
  onJobLens?: (lens: JobLens) => void;
}) {
  return (
    <nav aria-label="Explore lenses" className="inline-flex rounded-md border border-border p-0.5">
      {LENSES.filter((lens) => signedIn || !lens.needsAccount).map((lens) => {
        const active = lens.id === current;
        if (lens.jobLens && onJobLens) {
          const jobLens = lens.jobLens;
          return (
            <button
              key={lens.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onJobLens(jobLens)}
              className={itemClass(active)}
            >
              {lens.label}
            </button>
          );
        }
        return (
          <Link key={lens.id} to={lens.to} aria-current={active ? "page" : undefined} className={itemClass(active)}>
            {lens.label}
          </Link>
        );
      })}
    </nav>
  );
}
