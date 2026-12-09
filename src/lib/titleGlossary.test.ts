import { describe, expect, it } from "vitest";

import { jobDisplayTitle } from "./jobListDisplay";
import { glossTitle } from "./titleGlossary";

describe("glossTitle", () => {
  it.each([
    ["Java utvecklare", "Java developer"],
    ["Systemutvecklare inom fordonsindustrin", "Systems developer in fordonsindustrin"],
    ["Junior mjukvaruutvecklare", "Junior software developer"],
    ["Mjukvaruingenjör till B3 Next", "Software engineer at B3 Next"],
    ["C/C++-utvecklare till B3 Next", "C/C++ developer at B3 Next"],
    ["Bli vår nästa Systemutvecklare (.NET-utvecklare)", "Become our next Systems developer (.NET developer)"],
    ["Testare och testledare", "Tester and test lead"],
    ["Backendutvecklare sökes", "Backend developer wanted"],
    ["IT-tekniker, Göteborg", "IT technician, Göteborg"],
  ])("%s → %s", (sv, en) => {
    expect(glossTitle(sv)).toBe(en);
  });

  it("translates only the role when the rest is Swedish prose, never mixing in English glue words", () => {
    expect(glossTitle("Mjukvaruutvecklare – bygg framtidens lösningar med oss")).toBe(
      "Software developer – bygg framtidens lösningar med oss",
    );
  });

  it("handles slash and plural role words", () => {
    expect(glossTitle("Systemutvecklare/Lösningsarkitekt - ServiceNow")).toBe("Systems developer/Solutions architect - ServiceNow");
    expect(glossTitle("Projektledare / Verksamhetsutvecklare")).toBe("Project manager / Business developer");
    expect(glossTitle("Testutvecklare inom AI till Knowit i Stockholm")).toBe("Test developer in AI at Knowit in Stockholm");
  });

  it("leaves titles it can't improve alone", () => {
    expect(glossTitle("Kock till restaurang")).toBeNull();
    expect(glossTitle("Software Engineer")).toBeNull();
  });
});

describe("jobDisplayTitle", () => {
  it("prefers a real translation, then the glossary, then the original", () => {
    expect(jobDisplayTitle({ headline: "Java utvecklare", headline_en: "Java Developer", lang: "sv" })).toBe("Java Developer");
    expect(jobDisplayTitle({ headline: "Java utvecklare", headline_en: null, lang: "sv" })).toBe("Java developer");
    expect(jobDisplayTitle({ headline: "Kock", headline_en: null, lang: "sv" })).toBe("Kock");
    expect(jobDisplayTitle({ headline: "Java utvecklare", headline_en: null, lang: "en" })).toBe("Java utvecklare");
  });
});
