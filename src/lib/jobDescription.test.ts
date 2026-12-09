import { describe, expect, it } from "vitest";

import { normalizeJobDescription, parseJobDescriptionSections } from "@/lib/jobDescription";

describe("jobDescription", () => {
  it("decodes HTML entities and preserves paragraph breaks", () => {
    const raw = "&lt;p&gt;We build software.&lt;/p&gt;&lt;p&gt;&lt;strong&gt;Key Responsibilities&lt;/strong&gt;&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Ship features&lt;/li&gt;&lt;/ul&gt;";
    const normalized = normalizeJobDescription(raw);
    expect(normalized).toContain("We build software.");
    expect(normalized).toContain("Key Responsibilities");
    expect(normalized).toContain("• Ship features");
  });

  it("splits structured sections from plain text", () => {
    const raw =
      "About the role. We are growing fast. Key Responsibilities: Build APIs and services. What we offer: Flexible remote work.";
    const sections = parseJobDescriptionSections(raw);
    expect(sections.some((section) => section.title === "Key Responsibilities")).toBe(true);
    expect(sections.some((section) => section.title === "What we offer")).toBe(true);
  });

  it("recognises common Swedish headings when they stand on their own line", () => {
    const raw = "Vi söker en utvecklare.\n\nOm tjänsten\nDu bygger API:er.\n\nVem är du?\nNyfiken.\n\nMeriterande\n• Go";
    const titles = parseJobDescriptionSections(raw).map((section) => section.title);
    expect(titles).toEqual([null, "Om tjänsten", "Vem är du?", "Meriterande"]);
  });

  it("does not split a sentence that merely starts with a heading word", () => {
    const raw = "Vi söker en utvecklare.\n\nMeriterande är erfarenhet av Go och Kubernetes.";
    expect(parseJobDescriptionSections(raw).map((section) => section.title)).toEqual([null]);
  });
});
