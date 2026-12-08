import { beforeEach, describe, expect, it } from "vitest";

import {
  DEFAULT_VIEW_PREFS,
  activeFilterChips,
  addSeen,
  loadSeen,
  loadViewPrefs,
  saveViewPrefs,
} from "@/lib/exploreViewState";

class MemoryKV {
  data = new Map<string, string>();
  getItem(key: string) {
    return this.data.has(key) ? (this.data.get(key) as string) : null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

const allowed = { sorts: ["relevance", "deadline", "newest", "ats_desc"], lenses: ["high_signal", "broad", "graduate_trainee"] };

describe("seen jobs", () => {
  let local: MemoryKV;
  beforeEach(() => {
    local = new MemoryKV();
  });

  it("remembers opened jobs without duplicates", () => {
    addSeen(local, 1);
    addSeen(local, 2);
    const seen = addSeen(local, 1);
    expect(Array.from(seen).sort()).toEqual([1, 2]);
    expect(loadSeen(local).has(2)).toBe(true);
  });

  it("keeps at most 3000 ids, dropping the oldest", () => {
    for (let id = 1; id <= 3001; id += 1) addSeen(local, id);
    const seen = loadSeen(local);
    expect(seen.size).toBe(3000);
    expect(seen.has(1)).toBe(false);
    expect(seen.has(3001)).toBe(true);
  });

  it("treats corrupt storage as nothing seen", () => {
    local.setItem("swejobs.jobs.seen-ids", "[[[");
    expect(loadSeen(local).size).toBe(0);
  });
});

describe("view prefs", () => {
  let local: MemoryKV;
  beforeEach(() => {
    local = new MemoryKV();
  });

  it("round-trips saved prefs", () => {
    saveViewPrefs(local, { ...DEFAULT_VIEW_PREFS, sortBy: "newest", remoteOnly: true, postedWithin: "7d", hideSeen: true });
    expect(loadViewPrefs(local, allowed)).toMatchObject({ sortBy: "newest", remoteOnly: true, postedWithin: "7d", hideSeen: true });
  });

  it("drops values that no longer exist", () => {
    local.setItem(
      "swejobs.explore.view-prefs.v2",
      JSON.stringify({ sortBy: "removed_sort", lens: "gone", postedWithin: "1y", lang: "fr", remoteOnly: "yes", hideSeen: true }),
    );
    expect(loadViewPrefs(local, allowed)).toEqual({ hideSeen: true });
  });

  it("starts fresh: newest first, last two weeks, ignoring prefs saved before that default", () => {
    expect(DEFAULT_VIEW_PREFS).toMatchObject({ sortBy: "newest", postedWithin: "14d" });
    local.setItem("swejobs.explore.view-prefs", JSON.stringify({ sortBy: "relevance", postedWithin: "any" }));
    expect(loadViewPrefs(local, allowed)).toEqual({});
  });

  it("returns nothing for corrupt storage", () => {
    local.setItem("swejobs.explore.view-prefs.v2", "{oops");
    expect(loadViewPrefs(local, allowed)).toEqual({});
  });
});

describe("activeFilterChips", () => {
  it("lists only filters that differ from the defaults", () => {
    const chips = activeFilterChips({ ...DEFAULT_VIEW_PREFS, remoteOnly: true }, "rust");
    expect(chips.map((chip) => chip.label)).toEqual(["“rust”", "Remote only"]);
  });

  it("shows a chip when you widen the window past two weeks", () => {
    expect(activeFilterChips({ ...DEFAULT_VIEW_PREFS, postedWithin: "any" }, "").map((chip) => chip.label)).toEqual(["Any time"]);
  });

  it("is empty for the default view", () => {
    expect(activeFilterChips(DEFAULT_VIEW_PREFS, "  ")).toEqual([]);
  });
});
