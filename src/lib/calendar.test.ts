import { describe, expect, it } from "vitest";

import { buildDeadlineIcs, googleCalendarUrl } from "./calendar";

const event = {
  title: "Deadline: Backend Engineer at Klarna",
  date: "2026-12-15",
  details: "Apply before the deadline.",
  url: "https://example.com/jobs/1",
  uid: "job-1",
};

describe("googleCalendarUrl", () => {
  it("creates an all-day event on the deadline", () => {
    const url = new URL(googleCalendarUrl(event));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe(event.title);
    expect(url.searchParams.get("dates")).toBe("20261215/20261216");
    expect(url.searchParams.get("details")).toContain("https://example.com/jobs/1");
  });

  it("rolls the end date over month and year boundaries", () => {
    const url = new URL(googleCalendarUrl({ ...event, date: "2026-12-31" }));
    expect(url.searchParams.get("dates")).toBe("20261231/20270101");
  });
});

describe("buildDeadlineIcs", () => {
  it("builds a valid all-day VEVENT with a reminder the day before", () => {
    const ics = buildDeadlineIcs(event, new Date("2026-12-08T10:00:00Z"));
    const lines = ics.split("\r\n");
    expect(lines[0]).toBe("BEGIN:VCALENDAR");
    expect(lines).toContain("DTSTART;VALUE=DATE:20261215");
    expect(lines).toContain("DTEND;VALUE=DATE:20261216");
    expect(lines).toContain("UID:job-1@swejobs");
    expect(lines).toContain("DTSTAMP:20261208T100000Z");
    expect(lines).toContain("TRIGGER:-P1D");
    expect(lines.at(-2)).toBe("END:VCALENDAR");
  });

  it("escapes commas, semicolons and newlines", () => {
    const ics = buildDeadlineIcs({ ...event, title: "Deadline: Dev, Platform; Team", details: "Line one\nLine two" });
    expect(ics).toContain("SUMMARY:Deadline: Dev\\, Platform\\; Team");
    expect(ics).toContain("Line one\\nLine two");
  });
});
