import { Fragment } from "react";

import { cn } from "@/lib/utils";

/**
 * sponsor: green, "Sponsors visa" only. soon: amber, "Closes …" only.
 * check: the pipeline isn't sure ("Check: may need Swedish"). muted / struck: weaker facts.
 */
export type TagTone = "sponsor" | "soon" | "check" | "muted" | "struck";

export type Tag = { key: string; label: string; tone?: TagTone; title?: string };

const COLOURED: ReadonlySet<TagTone> = new Set(["sponsor", "soon"]);

const TONE_CLASS: Record<TagTone, string> = {
  sponsor: "font-medium text-success",
  soon: "font-medium text-warning",
  check: "text-foreground/80 underline decoration-dotted decoration-foreground/40 underline-offset-[3px]",
  muted: "text-muted-foreground/80",
  struck: "text-muted-foreground/80 line-through decoration-muted-foreground/50",
};

/** Facts about a role as plain text joined by dots: "Graduate · No experience · Sponsors visa". Colour on one at most. */
export function TagLine({ tags, className }: { tags: readonly Tag[]; className?: string }) {
  if (tags.length === 0) return null;
  let colourUsed = false;
  return (
    <span className={cn("flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-meta text-muted-foreground", className)}>
      {tags.map((tag, index) => {
        let tone = tag.tone;
        if (tone && COLOURED.has(tone)) {
          if (colourUsed) tone = undefined;
          colourUsed = true;
        }
        return (
          <Fragment key={tag.key}>
            {index > 0 ? (
              <span aria-hidden className="text-muted-foreground/50">
                ·
              </span>
            ) : null}
            <span title={tag.title} className={cn("whitespace-nowrap", tone ? TONE_CLASS[tone] : null)}>
              {tag.label}
            </span>
          </Fragment>
        );
      })}
    </span>
  );
}
