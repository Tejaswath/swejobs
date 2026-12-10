import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { HIDDEN_JOBS_KEY, useHiddenJobs } from "@/hooks/useHiddenJobs";

describe("useHiddenJobs", () => {
  beforeEach(() => window.localStorage.clear());

  it("hides a role everywhere at once and remembers it", () => {
    const today = renderHook(() => useHiddenJobs());
    const explore = renderHook(() => useHiddenJobs());

    act(() => today.result.current.hide(42));

    expect(today.result.current.hiddenIds.has(42)).toBe(true);
    expect(explore.result.current.hiddenIds.has(42)).toBe(true);
    expect(JSON.parse(window.localStorage.getItem(HIDDEN_JOBS_KEY)!)).toEqual([42]);
  });

  it("reads roles hidden in an earlier visit and can clear them", () => {
    window.localStorage.setItem(HIDDEN_JOBS_KEY, JSON.stringify([7, "junk", 9]));
    const { result } = renderHook(() => useHiddenJobs());
    expect([...result.current.hiddenIds].sort()).toEqual([7, 9]);

    act(() => result.current.clear());
    expect(result.current.hiddenIds.size).toBe(0);
  });
});
