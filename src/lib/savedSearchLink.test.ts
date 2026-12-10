import { describe, expect, it } from "vitest";

import { savedSearchHref, viewToSavedSearch } from "./savedSearchLink";

describe("savedSearchHref", () => {
  it("opens Explore with the search's words and switches", () => {
    expect(
      savedSearchHref({ keywords: ["react", " node "], remote_only: true, english_only: true, lens: "graduate_trainee", include_jobtech_in_high_signal: false }),
    ).toBe("/jobs?search=react+node&remote=1&lang=en&lens=graduate_trainee");
  });

  it("leaves out the default lens and empty words", () => {
    expect(savedSearchHref({ keywords: [], remote_only: false, english_only: null, lens: "broad", include_jobtech_in_high_signal: null })).toBe("/jobs");
    expect(savedSearchHref({ keywords: null, remote_only: null, english_only: null, lens: null, include_jobtech_in_high_signal: true })).toBe("/jobs?jobtech=1");
  });
});

describe("viewToSavedSearch", () => {
  const base = { search: "", remoteOnly: false, lang: "all", lens: "broad", includeJobtech: false };

  it("turns what's on screen into a saved search, named after it", () => {
    expect(viewToSavedSearch({ ...base, search: "  react  ", remoteOnly: true, lang: "en" })).toEqual({
      name: "react · remote · English",
      keywords: ["react"],
      remote_only: true,
      english_only: true,
      lens: "broad",
      include_jobtech_in_high_signal: false,
    });
    expect(viewToSavedSearch({ ...base, lens: "graduate_trainee" })?.name).toBe("All roles · graduate");
  });

  it("has nothing to save on the plain default view", () => {
    expect(viewToSavedSearch(base)).toBeNull();
    expect(viewToSavedSearch({ ...base, search: "   " })).toBeNull();
  });

  it("round-trips: the saved search opens the same view", () => {
    const saved = viewToSavedSearch({ ...base, search: "data engineer", lang: "en" })!;
    expect(savedSearchHref(saved)).toBe("/jobs?search=data+engineer&lang=en");
  });
});
