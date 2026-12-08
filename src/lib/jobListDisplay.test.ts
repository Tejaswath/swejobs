import { describe, expect, it } from "vitest";

import { deadlineShowsInList, jobTimingSummary, listCareerLabel, listLocationHint } from "@/lib/jobListDisplay";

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

  it("prefers remote over municipality in the list hint", () => {
    expect(listLocationHint({ municipality: "Stockholm", remote_flag: true })).toBe("Remote");
    expect(listLocationHint({ municipality: "Stockholm", remote_flag: false })).toBe("Stockholm");
  });
});

describe("jobTimingSummary", () => {
  const now = new Date(2026, 11, 8, 10, 0, 0); // Tue 8 Dec 2026, local time

  it("spells out the deadline with days left", () => {
    const summary = jobTimingSummary("2026-12-10", "2026-12-01T09:00:00Z", now);
    expect(summary.deadlineLabel).toBe("Apply by Thu 10 Dec · 2 days left");
    expect(summary.deadlineTone).toBe("soon");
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
