/** The Explore link that reruns a saved search. For You is Explore's default lens, so it's left out. */
export function savedSearchHref(search: {
  keywords: string[] | null;
  remote_only: boolean | null;
  english_only: boolean | null;
  lens: string | null;
  include_jobtech_in_high_signal: boolean | null;
}): string {
  const params = new URLSearchParams();
  const query = (search.keywords ?? []).map((keyword) => keyword.trim()).filter(Boolean).join(" ");
  if (query) params.set("search", query);
  if (search.remote_only) params.set("remote", "1");
  if (search.english_only) params.set("lang", "en");
  if (search.lens && search.lens !== "broad") params.set("lens", search.lens);
  if (search.include_jobtech_in_high_signal) params.set("jobtech", "1");
  const qs = params.toString();
  return qs ? `/jobs?${qs}` : "/jobs";
}

/** What Explore is showing: the parts a saved search can hold. */
export type ExploreView = { search: string; remoteOnly: boolean; lang: string; lens: string; includeJobtech: boolean };

export type SavedSearchDraft = {
  name: string;
  keywords: string[];
  remote_only: boolean;
  english_only: boolean;
  lens: string;
  include_jobtech_in_high_signal: boolean;
};

/** The saved search for what's on screen, named after it ("react · remote · English"); null for the plain default view. */
export function viewToSavedSearch(view: ExploreView): SavedSearchDraft | null {
  const query = view.search.trim();
  const english = view.lang === "en";
  const graduate = view.lens === "graduate_trainee";
  if (!query && !view.remoteOnly && !english && view.lens === "broad" && !view.includeJobtech) return null;
  const name = [query || "All roles", view.remoteOnly && "remote", english && "English", graduate && "graduate"]
    .filter(Boolean)
    .join(" · ");
  return {
    name,
    keywords: query ? [query] : [],
    remote_only: view.remoteOnly,
    english_only: english,
    lens: view.lens,
    include_jobtech_in_high_signal: view.includeJobtech,
  };
}
