import { Bookmark } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { useSavedSearches } from "@/hooks/useSavedSearches";
import { savedSearchHref, viewToSavedSearch, type ExploreView } from "@/lib/savedSearchLink";

/** Saved searches next to Filters: rerun one, or save what's on screen in one click. */
export function SavedSearchMenu({ userId, view }: { userId: string; view: ExploreView }) {
  const { toast } = useToast();
  const { searches, isLoading, isError, save } = useSavedSearches(userId);
  const draft = viewToSavedSearch(view);
  const alreadySaved = !!draft && searches.some((search) => savedSearchHref(search) === savedSearchHref(draft));

  const saveCurrent = () => {
    if (!draft || alreadySaved) return;
    save.mutate(draft, {
      onSuccess: () => toast({ title: "Search saved", description: draft.name }),
      onError: (error) =>
        toast({
          title: "Couldn't save this search",
          description: error instanceof Error ? error.message : "Try again in a moment.",
          variant: "destructive",
        }),
    });
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-10 gap-2 text-muted-foreground hover:text-foreground" aria-label="Saved searches">
          <Bookmark className="h-4 w-4" />
          <span className="hidden sm:inline">Saved</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(calc(100vw-2rem),18rem)] p-1">
        {isLoading ? (
          <p className="px-2 py-2 text-meta text-muted-foreground">Loading…</p>
        ) : isError ? (
          <p className="px-2 py-2 text-meta text-danger">Saved searches couldn't load.</p>
        ) : searches.length === 0 ? (
          <p className="px-2 py-2 text-meta text-muted-foreground">No saved searches yet.</p>
        ) : (
          <ul aria-label="Your saved searches" className="max-h-64 overflow-y-auto">
            {searches.map((search) => (
              <li key={search.id}>
                <Link
                  to={savedSearchHref(search)}
                  className="block truncate rounded-sm px-2 py-1.5 text-meta text-foreground hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {search.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-1 border-t border-border pt-1">
          <button
            type="button"
            onClick={saveCurrent}
            disabled={!draft || alreadySaved || save.isPending}
            className="w-full rounded-sm px-2 py-1.5 text-left text-meta font-medium text-primary hover:bg-accent disabled:cursor-default disabled:text-muted-foreground disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {alreadySaved ? "This search is saved" : "Save this search"}
          </button>
          {!draft ? <p className="px-2 pb-1 text-micro text-muted-foreground">Type a search or set a filter first.</p> : null}
          <Link
            to="/searches"
            className="block rounded-sm px-2 py-1.5 text-meta text-muted-foreground hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Manage saved searches
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
