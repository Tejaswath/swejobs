import { describe, expect, it } from "vitest";

import { CONSULTANCIES, consultancyForCanonical } from "./consultancies";

describe("CONSULTANCIES registry", () => {
  it("has unique keys", () => {
    const keys = CONSULTANCIES.map((entry) => entry.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("stores canonicals as the pipeline writes them: lowercase, single-spaced", () => {
    for (const entry of CONSULTANCIES) {
      for (const canonical of entry.canonicals) expect(canonical).toMatch(/^[a-z0-9åäöé]+( [a-z0-9åäöé]+)*$/);
    }
  });

  it("never claims one canonical for two firms", () => {
    const all = CONSULTANCIES.flatMap((entry) => entry.canonicals);
    expect(new Set(all).size).toBe(all.length);
  });

  it("links only over https", () => {
    for (const entry of CONSULTANCIES) {
      for (const url of [entry.careersUrl, entry.openApplicationUrl, entry.programme?.url].filter(Boolean)) {
        expect(url).toMatch(/^https:\/\//);
      }
    }
  });

  it("covers the firms the owner named and the big junior hirers", () => {
    for (const key of ["afry", "knowit", "hiq", "sopra-steria", "tieto", "capgemini", "academic-work"]) {
      expect(CONSULTANCIES.some((entry) => entry.key === key)).toBe(true);
    }
  });

  it("maps legacy canonicals back to their firm", () => {
    expect(consultancyForCanonical("academic work sweden")?.key).toBe("academic-work");
    expect(consultancyForCanonical("capgemini engineering sverige")?.key).toBe("capgemini");
    expect(consultancyForCanonical("spotify")).toBeUndefined();
  });
});
