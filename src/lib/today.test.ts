import { describe, expect, it } from "vitest";

import { closingThisWeek, followUpsDue, greetingFor } from "@/lib/today";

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
        { id: "t1", recruiter_id: "r1", sent_at: "2026-12-01T09:00:00Z", follow_up_on: "2026-12-09", replied_at: null, recruiter_name: "Anna", company: "Spotify" },
        { id: "t2", recruiter_id: "r2", sent_at: "2026-12-01T09:00:00Z", follow_up_on: "2026-12-08", replied_at: "2026-12-08T10:00:00Z", recruiter_name: "Bo", company: "Klarna" },
        { id: "t3", recruiter_id: "r3", sent_at: "2026-12-01T09:00:00Z", follow_up_on: "2026-12-10", replied_at: null, recruiter_name: "Cy", company: "King" },
      ],
      now,
    );
    expect(due.map((item) => item.id)).toEqual(["t1"]);
    expect(due[0]).toMatchObject({ kind: "outreach", title: "Anna", company: "Spotify" });
  });

  it("only looks at the latest message to each contact", () => {
    const touch = (id: string, recruiter_id: string, sent_at: string, follow_up_on: string, replied_at: string | null = null) => ({
      id, recruiter_id, sent_at, follow_up_on, replied_at, recruiter_name: recruiter_id, company: "Acme",
    });
    const due = followUpsDue(
      [],
      [
        // r1: first message overdue, follow-up sent later and not due yet -> nothing due
        touch("old1", "r1", "2026-11-20T09:00:00Z", "2026-11-27"),
        touch("new1", "r1", "2026-12-07T09:00:00Z", "2026-12-14"),
        // r2: older message overdue, latest one got a reply -> nothing due
        touch("new2", "r2", "2026-12-05T09:00:00Z", "2026-12-12", "2026-12-08T09:00:00Z"),
        touch("old2", "r2", "2026-11-20T09:00:00Z", "2026-11-27"),
        // r3: latest message is due -> due
        touch("new3", "r3", "2026-12-01T09:00:00Z", "2026-12-08"),
      ],
      now,
    );
    expect(due.map((item) => item.id)).toEqual(["new3"]);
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

describe("greetingFor", () => {
  it("greets by local time of day", () => {
    expect(greetingFor(new Date(2026, 11, 9, 7, 0))).toBe("Good morning");
    expect(greetingFor(new Date(2026, 11, 9, 13, 0))).toBe("Good afternoon");
    expect(greetingFor(new Date(2026, 11, 9, 19, 0))).toBe("Good evening");
    expect(greetingFor(new Date(2026, 11, 9, 2, 0))).toBe("Good evening");
  });
});
