import { describe, expect, it } from "vitest";

import { JOBS_DETAIL_COLUMNS, JOBS_LIST_COLUMNS, QUERY_CLIENT_DEFAULTS } from "./jobQueries";

describe("jobs list query", () => {
  it("never downloads full descriptions for list views (free-tier egress)", () => {
    const columns = JOBS_LIST_COLUMNS.split(",").map((column) => column.trim());
    expect(columns).not.toContain("description");
    expect(columns).not.toContain("description_en");
    expect(columns).toContain("headline");
    expect(columns).toContain("years_required_min");
  });

  it("fetches the description only for the opened job", () => {
    expect(JOBS_DETAIL_COLUMNS).toContain("description");
    expect(JOBS_DETAIL_COLUMNS).toContain("description_en");
  });

  it("does not refetch on every window focus by default", () => {
    expect(QUERY_CLIENT_DEFAULTS.queries.refetchOnWindowFocus).toBe(false);
    expect(QUERY_CLIENT_DEFAULTS.queries.staleTime).toBeGreaterThanOrEqual(60_000);
  });
});
