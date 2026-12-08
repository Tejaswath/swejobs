import { describe, expect, it } from "vitest";

import { closingThisWeek, followUpsDue } from "@/lib/today";

const now = new Date(2026, 11, 9, 12, 0, 0); // Wed 9 Dec 2026
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
const app = (id: string, updatedDaysAgo: number, status = "applied") => ({
  id,
  status,
  company: "Acme",
  job_title: `Role ${id}`,
  applied_at: daysAgo(updatedDaysAgo),
  updated_at: daysAgo(updatedDaysAgo),
});

describe("followUpsDue", () => {
  it("flags applications with no update for 7 days", () => {
    const due = followUpsDue([app("a6", 6), app("a7", 7), app("i9", 9, "interviewing")], [], now);
    expect(due.map((item) => item.id)).toEqual(["a7"]);
    expect(due[0]).toMatchObject({ kind: "application", title: "Role a7", company: "Acme" });
  });

  it("flags outreach follow-ups that are due and unanswered", () => {
    const due = followUpsDue(
      [],
      [
        { id: "t1", follow_up_on: "2026-12-09", replied_at: null, recruiter_name: "Anna", company: "Spotify" },
        { id: "t2", follow_up_on: "2026-12-08", replied_at: "2026-12-08T10:00:00Z", recruiter_name: "Bo", company: "Klarna" },
        { id: "t3", follow_up_on: "2026-12-10", replied_at: null, recruiter_name: "Cy", company: "King" },
      ],
      now,
    );
    expect(due.map((item) => item.id)).toEqual(["t1"]);
    expect(due[0]).toMatchObject({ kind: "outreach", title: "Anna", company: "Spotify" });
  });
});

describe("closingThisWeek", () => {
  const job = (id: number, deadline: string | null) => ({ id, application_deadline: deadline });

  it("keeps unapplied roles closing within 7 days, soonest first", () => {
    const result = closingThisWeek(
      [job(1, "2026-12-15"), job(2, "2026-12-09"), job(3, "2026-12-17"), job(4, null), job(5, "2026-12-08"), job(6, "2026-12-12")],
      new Set([6]),
      now,
    );
    expect(result.map((item) => item.id)).toEqual([2, 1]);
  });
});
