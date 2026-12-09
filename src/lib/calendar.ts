/** Calendar export without any API: a Google Calendar link and a standard .ics file (Apple, Outlook, others). */

export type DeadlineEvent = {
  title: string;
  /** All-day date, YYYY-MM-DD. */
  date: string;
  details?: string;
  url?: string | null;
  uid: string;
};

function compactDate(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, "");
}

function nextDay(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + 1));
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

function detailsWithUrl(event: DeadlineEvent): string {
  return [event.details, event.url].filter(Boolean).join("\n\n");
}

export function googleCalendarUrl(event: DeadlineEvent): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${compactDate(event.date)}/${nextDay(event.date)}`,
    details: detailsWithUrl(event),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcs(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

function stamp(now: Date): string {
  return now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function buildDeadlineIcs(event: DeadlineEvent, now: Date = new Date()): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SweJobs//Deadlines//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${event.uid}@swejobs`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART;VALUE=DATE:${compactDate(event.date)}`,
    `DTEND;VALUE=DATE:${nextDay(event.date)}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `DESCRIPTION:${escapeIcs(detailsWithUrl(event))}`,
    ...(event.url ? [`URL:${event.url}`] : []),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcs(event.title)}`,
    "TRIGGER:-P1D",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];
  return lines.join("\r\n");
}

/** Starts a download of the .ics file in the browser. */
export function downloadIcs(event: DeadlineEvent, filename = "deadline.ics"): void {
  const blob = new Blob([buildDeadlineIcs(event)], { type: "text/calendar;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

/** Calendar event for a deadline that is still ahead, or null. */
export function deadlineCalendarEvent(
  deadline: string | null | undefined,
  calendar: { title: string; url?: string | null; uid: string },
): DeadlineEvent | null {
  const today = new Date().toLocaleDateString("sv-SE");
  if (!deadline || deadline.slice(0, 10) < today) return null;
  return {
    title: `Deadline: ${calendar.title}`,
    date: deadline.slice(0, 10),
    details: "Application deadline, saved from SweJobs.",
    url: calendar.url,
    uid: calendar.uid,
  };
}
