import { Heart } from "lucide-react";

import { cn } from "@/lib/utils";

type LikeButtonProps = {
  liked: boolean;
  onToggle: () => void;
  /** The role's title, for screen readers. */
  title: string;
  /** Show "More like this" / "Liked" next to the heart. */
  withLabel?: boolean;
  className?: string;
};

/** "More like this": similar roles move up in Top picks. */
export function LikeButton({ liked, onToggle, title, withLabel = false, className }: LikeButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label={liked ? `Liked: ${title}. Click to undo` : `More like this: ${title}`}
      title={liked ? "Liked. Similar roles move up." : "More like this"}
      onClick={onToggle}
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        liked ? "text-rose-600 hover:bg-rose-500/10 dark:text-rose-400" : "text-muted-foreground hover:bg-accent hover:text-foreground",
        className,
      )}
    >
      <Heart className={cn("h-3.5 w-3.5", liked && "fill-current")} aria-hidden />
      {withLabel ? <span>{liked ? "Liked" : "More like this"}</span> : null}
    </button>
  );
}
