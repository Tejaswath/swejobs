import { describe, expect, it } from "vitest";

import {
  appliedOnLabel,
  deadlineShort,
  deadlineShowsInList,
  deadlineUrgencyClass,
  freshnessGroup,
  formatDeadlineDisplay,
  isNewPosting,
  jobTimingSummary,
  listCareerLabel,
  listLocationHint,
  passesPostedWithin,
  postedAgeShort, listedDeadline } from "@/lib/jobListDisplay";

describe("jobListDisplay", () => {
  it("hides unspecified career labels in the default list", () => {
    expect(listCareerLabel("broad", "unknown_possible", "unknown")).toBeNull();
    expect(listCareerLabel("broad", "junior", "unknown")).toBe("junior");
    expect(listCareerLabel("graduate_trainee", "confirmed_graduate", "unknown")).toBe("confirmed graduate");
  });

  it("shows urgent deadlines only within seven days", () => {
    const today = new Date();
    const inThreeDays = new Date(today);
    inThreeDays.setDate(today.getDate() + 3);
    const iso = inThreeDays.toISOString().slice(0, 10);
    expect(deadlineShowsInList(iso)).toBe(true);
    expect(deadlineShowsInList(null)).toBe(false);
  });

  it("colours a list deadline red only when 2 days or fewer remain", () => {
    const inDays = (n: number) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    expect(deadlineUrgencyClass(inDays(0))).toContain("text-danger");
    expect(deadlineUrgencyClass(inDays(2))).toContain("text-danger");
    expect(deadlineUrgencyClass(inDays(3))).toBeNull();
    expect(deadlineUrgencyClass(inDays(6))).toBeNull();
  });

  it("prefers remote over municipality in the list hint", () => {
    expect(listLocationHint({ municipality: "Stockholm", remote_flag: true })).toBe("Remote · Stockholm");
    expect(listLocationHint({ municipality: "Remote (Sweden)", remote_flag: true })).toBe("Remote");
    expect(listLocationHint({ municipality: null, remote_flag: true })).toBe("Remote");
    expect(listLocationHint({ municipality: "Stockholm", remote_flag: false })).toBe("Stockholm");
  });
});

describe("jobTimingSummary", () => {
  const now = new Date(2026, 11, 8, 10, 0, 0); // Tue 8 Dec 2026, local time

  it("spells out the deadline with days left", () => {
    const summary = jobTimingSummary("2026-12-10", "2026-12-01T09:00:00Z", now);
    expect(summary.deadlineLabel).toBe("Apply by Thu 10 Dec · 2 days left");
    expect(summary.deadlineTone).toBe("urgent"); // red only at 2 days or fewer
    expect(jobTimingSummary("2026-12-11", null, now).deadlineTone).toBe("soon");
    expect(summary.postedLabel).toBe("Posted 7 days ago");
    expect(summary.possiblyStale).toBe(false);
  });

  it("flags today and tomorrow as urgent", () => {
    expect(jobTimingSummary("2026-12-08", null, now).deadlineLabel).toBe("Closes today (Tue 8 Dec)");
    expect(jobTimingSummary("2026-12-09", null, now).deadlineTone).toBe("urgent");
  });

  it("uses a calm tone for far deadlines", () => {
    expect(jobTimingSummary("2027-01-15", null, now).deadlineTone).toBe("normal");
  });

  it("says when no deadline is listed and marks long-open postings", () => {
    const summary = jobTimingSummary(null, "2026-09-28T10:19:51Z", now);
    expect(summary.deadlineLabel).toBe("No deadline listed");
    expect(summary.deadlineTone).toBe("none");
    expect(summary.postedLabel).toBe("Posted 2 months ago");
    expect(summary.possiblyStale).toBe(true);
  });
});

describe("posting freshness helpers", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();

  it("labels posting age compactly", () => {
    expect(postedAgeShort(hoursAgo(0.2), now)).toBe("<1h");
    expect(postedAgeShort(hoursAgo(3), now)).toBe("3h");
    expect(postedAgeShort(hoursAgo(48), now)).toBe("2d");
    expect(postedAgeShort(hoursAgo(15 * 24), now)).toBe("2w");
    expect(postedAgeShort(hoursAgo(70 * 24), now)).toBe("2mo");
    expect(postedAgeShort(null, now)).toBeNull();
  });

  it("marks postings under 24 hours as new", () => {
    expect(isNewPosting(hoursAgo(23), now)).toBe(true);
    expect(isNewPosting(hoursAgo(25), now)).toBe(false);
  });

  it("filters by posted window", () => {
    expect(passesPostedWithin(hoursAgo(48), "3d", now)).toBe(true);
    expect(passesPostedWithin(hoursAgo(96), "3d", now)).toBe(false);
  });

  it("has a two-week window", () => {
    expect(passesPostedWithin(hoursAgo(13 * 24), "14d", now)).toBe(true);
    expect(passesPostedWithin(hoursAgo(15 * 24), "14d", now)).toBe(false);
  });

  it("groups postings into today, this week and earlier", () => {
    expect(freshnessGroup(hoursAgo(5), now)).toBe("today");
    expect(freshnessGroup(hoursAgo(30), now)).toBe("week");
    expect(freshnessGroup(hoursAgo(8 * 24), now)).toBe("earlier");
    expect(freshnessGroup(null, now)).toBe("earlier");
  });

  it("keeps undated postings only when no window is set", () => {
    expect(passesPostedWithin(null, "any", now)).toBe(true);
    expect(passesPostedWithin(null, "7d", now)).toBe(false);
  });
});

describe("formatDeadlineDisplay", () => {
  it("describes missing and imminent deadlines", () => {
    expect(formatDeadlineDisplay(null)).toBe("Deadline not listed");
    const today = new Date();
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    expect(formatDeadlineDisplay(iso(today))).toBe("Closes today");
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    expect(formatDeadlineDisplay(iso(tomorrow))).toBe("Closes tomorrow");
  });
});

describe("deadlineShort", () => {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const inDays = (n: number) => {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate() + n);
  };

  it("names the weekday for a deadline in the coming week", () => {
    const day = inDays(4);
    expect(deadlineShort(iso(day))).toBe(`Closes ${day.toLocaleDateString("en-GB", { weekday: "short" })}`);
    expect(deadlineShort(iso(inDays(0)))).toBe("Closes today");
    expect(deadlineShort(iso(inDays(1)))).toBe("Closes tomorrow");
  });

  it("gives a date when the deadline is further away, and nothing when it's missing, bad or past", () => {
    const day = inDays(20);
    expect(deadlineShort(iso(day))).toBe(`Closes ${day.getDate()} ${day.toLocaleDateString("en-GB", { month: "short" })}`);
    expect(deadlineShort(null)).toBeNull();
    expect(deadlineShort("soon")).toBeNull();
    expect(deadlineShort(iso(inDays(-1)))).toBeNull();
  });
});

describe("appliedOnLabel", () => {
  const now = new Date(2026, 11, 10, 12);
  it("says when you applied", () => {
    expect(appliedOnLabel("2026-12-10T08:00:00Z", now)).toBe("Applied ✓ 10 Dec");
    expect(appliedOnLabel("2026-11-02", now)).toBe("Applied ✓ 2 Nov");
  });
  it("adds the year when it isn't this year", () => {
    expect(appliedOnLabel("2025-12-30", now)).toBe("Applied ✓ 30 Dec 2025");
  });
  it("leaves the date out when it isn't known", () => {
    expect(appliedOnLabel(null, now)).toBe("Applied ✓");
    expect(appliedOnLabel("not a date", now)).toBe("Applied ✓");
  });
});

describe("listedDeadline", () => {
  it("reads the job board's date when the ad states an earlier one", () => {
    expect(listedDeadline(["fresh_post", "deadline:listed:2027-06-09"])).toBe("2027-06-09");
    expect(listedDeadline(["fresh_post"])).toBeNull();
    expect(listedDeadline(null)).toBeNull();
    expect(listedDeadline(["deadline:listed:soon"])).toBeNull();
  });
});

