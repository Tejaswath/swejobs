import { describe, expect, it } from "vitest";
import { safeExternalHref } from "@/lib/safeUrl";

describe("safeExternalHref", () => {
  it("keeps http and https links", () => {
    expect(safeExternalHref("https://spotify.com/jobs/1")).toBe("https://spotify.com/jobs/1");
    expect(safeExternalHref("  http://example.se/a?b=1 ")).toBe("http://example.se/a?b=1");
  });

  it("drops script and data links in any casing or spacing", () => {
    for (const raw of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)//?x=123",
      " \tjavascript:alert(1)",
      "java\nscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
    ]) {
      expect(safeExternalHref(raw), raw).toBeNull();
    }
  });

  it("drops empty and relative values", () => {
    expect(safeExternalHref(null)).toBeNull();
    expect(safeExternalHref(undefined)).toBeNull();
    expect(safeExternalHref("")).toBeNull();
    expect(safeExternalHref("/jobs/1")).toBeNull();
    expect(safeExternalHref("not a url")).toBeNull();
  });
});
