import { describe, expect, it } from "vitest";

import { nextActionLabel } from "@/lib/pipeline";
import { followUpsDue } from "@/lib/today";

// The two pages must agree on every application: Today lists it exactly when Pipeline says "Follow up now".
describe("Today and Pipeline agree on follow-ups", () => {
  const app = (applied_at: string, updated_at: string, status = "applied") => ({
    id: "a",
    status,
    company: "Acme",
    job_title: "Engineer",
    applied_at,
    updated_at,
  });
  const agree = (row: ReturnType<typeof app>, now: Date) => {
    const today = followUpsDue([row], [], now).length > 0;
    const pipeline = nextActionLabel(row, now)?.due ?? false;
    expect({ today, pipeline }).toEqual({ today: pipeline, pipeline });
    return today;
  };

  it("late-evening change, morning check two weeks on", () => {
    expect(agree(app("2026-11-26T18:00:00", "2026-11-26T18:00:00"), new Date(2026, 11, 10, 9))).toBe(true);
  });

  it("counts from the last change, on both pages", () => {
    expect(agree(app("2026-11-01T09:00:00", "2026-12-01T09:00:00"), new Date(2026, 11, 10, 12))).toBe(false);
    expect(agree(app("2026-11-01T09:00:00", "2026-11-20T09:00:00"), new Date(2026, 11, 10, 12))).toBe(true);
  });

  it("a day short of two weeks is not due anywhere", () => {
    expect(agree(app("2026-11-27T08:00:00", "2026-11-27T08:00:00"), new Date(2026, 11, 10, 23))).toBe(false);
  });

  it("across the end of daylight saving time", () => {
    expect(agree(app("2026-10-11T23:30:00", "2026-10-11T23:30:00"), new Date(2026, 9, 25, 0, 15))).toBe(true);
  });

  it("only for roles still waiting on a reply", () => {
    for (const status of ["oa", "interviewing", "offer", "rejected", "withdrawn", "something_new"]) {
      expect(agree(app("2026-10-01T09:00:00", "2026-10-01T09:00:00", status), new Date(2026, 11, 10))).toBe(false);
    }
  });
});
