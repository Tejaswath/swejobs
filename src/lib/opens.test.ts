import { describe, expect, it } from "vitest";

import { startupPixelUrl, visibleOpens } from "./opens";

describe("visibleOpens", () => {
  const sentAt = "2026-12-10T09:00:00.000Z";

  it("ignores your own views of the draft and the Sent copy right after sending", () => {
    expect(visibleOpens(["2026-12-10T08:55:00.000Z", "2026-12-10T09:01:00.000Z"], sentAt)).toBe(0);
  });

  it("counts opens from two minutes after sending", () => {
    expect(visibleOpens(["2026-12-10T09:01:00.000Z", "2026-12-10T09:05:00.000Z", "2026-12-10T12:00:00.000Z", "2026-12-11T08:00:00.000Z"], sentAt)).toBe(3);
  });

  it("is zero before the email is sent or with no events", () => {
    expect(visibleOpens(["2026-12-10T12:00:00.000Z"], null)).toBe(0);
    expect(visibleOpens([], sentAt)).toBe(0);
    expect(visibleOpens(null, sentAt)).toBe(0);
  });
});

describe("startupPixelUrl", () => {
  it("points at the track-pixel function with the row id", () => {
    expect(startupPixelUrl("https://abc.supabase.co", "row-1")).toBe("https://abc.supabase.co/functions/v1/track-pixel?kind=startup&id=row-1");
    expect(startupPixelUrl("https://abc.supabase.co/", "row 1")).toBe("https://abc.supabase.co/functions/v1/track-pixel?kind=startup&id=row%201");
  });
});
