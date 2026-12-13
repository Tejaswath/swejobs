import { describe, expect, it } from "vitest";

import { buildTodayQueue, closingShownInExplore, closingThisWeek, closingWeekEnd, followUpsDue, greetingFor, todayHeader, type QueueJob } from "@/lib/today";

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
  it("flags applications with no reply 14 days after applying", () => {
    const due = followUpsDue([app("a13", 13), app("a14", 14), app("i20", 20, "interviewing")], [], now);
    expect(due.map((item) => item.id)).toEqual(["a14"]);
    expect(due[0]).toMatchObject({ kind: "application", title: "Role a14", company: "Acme", dueLabel: "No reply in 14 days" });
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

describe("todayHeader", () => {
  const thu = new Date(2026, 11, 10, 9, 0); // Thu 10 Dec 2026

  it("puts the date first and counts down to your deadline", () => {
    expect(todayHeader({ now: thu, deadline: "2027-02-15", appliedThisWeek: 7, interviewing: 0 })).toEqual({
      title: "Thursday 10 Dec",
      detail: "67 days to 15 Feb · 7 applied this week",
    });
  });

  it("says when nothing is applied yet and adds interviews", () => {
    expect(todayHeader({ now: thu, deadline: null, appliedThisWeek: 0, interviewing: 2 }).detail).toBe(
      "No applications yet this week · 2 interviewing",
    );
    expect(todayHeader({ now: thu, deadline: null, appliedThisWeek: 1, interviewing: 0 }).detail).toBe("1 applied this week");
  });

  it("handles the last days and skips a past or broken deadline", () => {
    expect(todayHeader({ now: thu, deadline: "2026-12-11", appliedThisWeek: 1, interviewing: 0 }).detail).toBe("1 day to 11 Dec · 1 applied this week");
    expect(todayHeader({ now: thu, deadline: "2026-12-10", appliedThisWeek: 1, interviewing: 0 }).detail).toBe("10 Dec is today · 1 applied this week");
    expect(todayHeader({ now: thu, deadline: "2026-12-01", appliedThisWeek: 1, interviewing: 0 }).detail).toBe("1 applied this week");
    expect(todayHeader({ now: thu, deadline: "someday", appliedThisWeek: 1, interviewing: 0 }).detail).toBe("1 applied this week");
  });
});

describe("buildTodayQueue", () => {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const inDays = (n: number) => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
  const job = (id: number, extra: Partial<QueueJob> = {}): QueueJob => ({
    id,
    title: `Role ${id}`,
    company: "Acme",
    applyUrl: `https://acme.com/jobs/${id}`,
    sourceUrl: `https://acme.com/jobs/${id}`,
    deadline: null,
    publishedAt: daysAgo(1),
    tags: [],
    ...extra,
  });
  const empty = { closing: [], drafts: [], saved: [], followUps: [], fresh: [] };

  it("orders sections by urgency and leaves out empty ones", () => {
    const sections = buildTodayQueue(
      {
        closing: [job(1, { deadline: inDays(2) })],
        drafts: [{ id: "d1", company: "Mistral", person: "Ada", draftUrl: "https://mail.google.com/mail/#drafts?compose=1" }],
        saved: [],
        followUps: [{ kind: "application", id: "a1", title: "Role 9", company: "Acme", dueLabel: "No reply in 14 days" }],
        fresh: [job(2)],
      },
      now,
    );
    expect(sections.map((section) => section.title)).toEqual(["Closes this week", "Ready to send", "Follow up", "New matches"]);
  });

  it("shows the deadline, not the age, and in amber", () => {
    const [closing] = buildTodayQueue({ ...empty, closing: [job(1, { deadline: inDays(1) })] }, now);
    expect(closing.items[0]).toMatchObject({ meta: "Closes tomorrow", metaTone: "soon", open: "/jobs?selected=1" });
    expect(closing.items[0].action).toEqual({ label: "Apply", href: "https://acme.com/jobs/1", external: true });
  });

  it("never turns a non-http feed link into an Apply href", () => {
    const [section] = buildTodayQueue({ ...empty, fresh: [job(7, { applyUrl: null, sourceUrl: "javascript:alert(1)" })] }, now);
    expect(section.items[0].action).toEqual({ label: "Open", href: "/jobs?selected=7", external: false });
  });

  it("asks you to decide on saved roles only after a day", () => {
    const sections = buildTodayQueue(
      {
        ...empty,
        saved: [
          { savedAt: daysAgo(3), job: job(5) },
          { savedAt: new Date(now.getTime() - 2 * 3_600_000).toISOString(), job: job(6) },
        ],
      },
      now,
    );
    expect(sections).toHaveLength(1);
    expect(sections[0].title).toBe("Decide");
    expect(sections[0].items.map((item) => item.key)).toEqual(["job-5"]);
    expect(sections[0].items[0].meta).toBe("Saved 3 days ago");
  });

  it("lists each role once, in its most urgent section", () => {
    const closingSaved = job(7, { deadline: inDays(3) });
    const sections = buildTodayQueue({ ...empty, closing: [closingSaved], saved: [{ savedAt: daysAgo(4), job: closingSaved }], fresh: [closingSaved, job(8)] }, now);
    expect(sections.map((section) => [section.title, section.items.map((item) => item.key)])).toEqual([
      ["Closes this week", ["job-7"]],
      ["New matches", ["job-8"]],
    ]);
  });

  it("keeps new matches to 10 and shows age unless a deadline is near", () => {
    const fresh = Array.from({ length: 14 }, (_, index) => job(100 + index, { publishedAt: new Date(now.getTime() - 3 * 3_600_000).toISOString() }));
    fresh[1] = job(101, { deadline: inDays(5) });
    const [section] = buildTodayQueue({ ...empty, fresh }, now);
    expect(section.items).toHaveLength(10);
    expect(section.items[0]).toMatchObject({ meta: "3h", metaTone: null });
    expect(section.items[1].metaTone).toBe("soon");
  });

  it("opens drafts in Gmail and sends follow-ups to where they're handled", () => {
    const sections = buildTodayQueue(
      {
        ...empty,
        drafts: [{ id: "d1", company: "Mistral", person: "Ada", draftUrl: "https://mail.google.com/mail/#drafts?compose=1" }],
        followUps: [
          { kind: "application", id: "a1", title: "Role 9", company: "Acme", dueLabel: "No reply in 14 days" },
          { kind: "outreach", id: "t1", title: "Ada", company: "Mistral", dueLabel: "Follow up today" },
        ],
      },
      now,
    );
    expect(sections[0].items[0]).toMatchObject({ title: "Mistral", subtitle: "To Ada", open: null });
    expect(sections[0].items[0].action).toEqual({ label: "Open draft", href: "https://mail.google.com/mail/#drafts?compose=1", external: true });
    expect(sections[1].items.map((item) => item.action)).toEqual([
      { label: "Follow up", href: "/applications?stage=applied", external: false },
      { label: "Follow up", href: "/people", external: false },
    ]);
  });

  it("marks new matches posted since your last visit, and names the company for its logo", () => {
    const visit = daysAgo(1);
    const [section] = buildTodayQueue(
      { ...empty, fresh: [job(20, { publishedAt: daysAgo(0.5), company: "Legora" }), job(21, { publishedAt: daysAgo(2) })] },
      now,
      { lastVisit: visit },
    );
    expect(section.items.map((item) => [item.key, item.isNew, item.company])).toEqual([
      ["job-20", true, "Legora"],
      ["job-21", false, "Acme"],
    ]);
  });

  it("keeps the closing list short, surer roles first, and links to the rest", () => {
    const check = [{ key: "lang:sv", label: "Check: may need Swedish", tone: "check" as const }];
    const closing = [job(1, { deadline: inDays(0), tags: check }), ...Array.from({ length: 7 }, (_, index) => job(2 + index, { deadline: inDays(1 + (index % 5)) }))];
    const [section] = buildTodayQueue({ ...empty, closing }, now);
    expect(section.items).toHaveLength(5);
    expect(section.items.map((item) => item.key)).not.toContain("job-1");
    expect(section.more).toEqual({ label: "See all 8 closing this week", href: "/jobs?deadline=week" });
  });

  it("opens a role in Explore when it has no posting link", () => {
    const [section] = buildTodayQueue({ ...empty, fresh: [job(9, { applyUrl: null, sourceUrl: null })] }, now);
    expect(section.items[0].action).toEqual({ label: "Open", href: "/jobs?selected=9", external: false });
  });

  it("drops saved roles that have closed, by deadline or because the posting is gone", () => {
    const sections = buildTodayQueue(
      {
        ...empty,
        saved: [
          { savedAt: daysAgo(10), job: job(1, { deadline: inDays(-1) }) },
          { savedAt: daysAgo(10), job: job(2), active: false },
          { savedAt: daysAgo(10), job: job(3, { deadline: inDays(0) }) },
          { savedAt: daysAgo(10), job: job(4) },
        ],
      },
      now,
    );
    expect(sections.find((section) => section.id === "decide")?.items.map((item) => item.key)).toEqual(["job-3", "job-4"]);
  });

  it("keeps a saved role that is 6th to close in Decide, while the rest of the closing list stays behind See all", () => {
    const closing = [1, 2, 3, 4, 5, 6, 7].map((id) => job(id, { deadline: inDays(3) }));
    const sections = buildTodayQueue(
      { ...empty, closing, saved: [{ savedAt: daysAgo(3), job: job(6, { deadline: inDays(3) }) }], fresh: [job(7, { deadline: inDays(3) }), job(8)] },
      now,
    );
    expect(sections.find((section) => section.id === "closing")?.items).toHaveLength(5);
    expect(sections.find((section) => section.id === "decide")?.items.map((item) => item.key)).toEqual(["job-6"]);
    expect(sections.find((section) => section.id === "new")?.items.map((item) => item.key)).toEqual(["job-8"]);
  });
});

describe("one closing-this-week list for Today and Explore", () => {
  it("runs seven days from today, not to Sunday", () => {
    expect(closingWeekEnd(new Date(2026, 11, 11, 15))).toBe("2026-12-18");
  });

  it("shows only roles Explore's settings would show: your countries, consultancies hidden unless you include them", () => {
    const job = (extra: Record<string, unknown>) => ({ reason_codes: ["country:SE"], consultancy_flag: false, is_direct_company_source: false, ...extra });
    const prefs = { countries: ["SE", "DK", "NO", "FI"] as const, hideConsultancies: true };
    expect(closingShownInExplore(job({}), prefs)).toBe(true);
    expect(closingShownInExplore(job({ reason_codes: ["country:XX"] }), prefs)).toBe(false);
    expect(closingShownInExplore(job({ consultancy_flag: true }), prefs)).toBe(false);
    expect(closingShownInExplore(job({ consultancy_flag: true, is_direct_company_source: true }), prefs)).toBe(true);
    expect(closingShownInExplore(job({ consultancy_flag: true }), { ...prefs, hideConsultancies: false })).toBe(true);
  });
});

describe("follow-up reminders open the right place", () => {
  it("opens the person for a message follow-up, and Pipeline for an application", () => {
    const due = followUpsDue(
      [{ id: "a1", status: "applied", company: "Acme", job_title: "Engineer", applied_at: "2026-11-01T09:00:00", updated_at: "2026-11-01T09:00:00" }],
      [{ id: "t1", recruiter_id: "r9", sent_at: "2026-12-01T09:00:00Z", follow_up_on: "2026-12-08", replied_at: null, recruiter_name: "Anna", company: "Spotify" }],
      new Date(2026, 11, 10, 12),
    );
    const sections = buildTodayQueue({ closing: [], drafts: [], saved: [], followUps: due, fresh: [] }, new Date(2026, 11, 10, 12));
    const items = sections.find((section) => section.id === "follow_up")!.items;
    expect(items.find((item) => item.title === "Anna")?.action.href).toBe("/people?contact=r9");
    expect(items.find((item) => item.title === "Engineer")?.action.href).toBe("/applications?stage=applied");
  });
});

