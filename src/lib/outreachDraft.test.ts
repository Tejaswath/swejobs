import { describe, expect, it } from "vitest";

import { buildDraft, consultancyDraftVars, CONSULTANCY_TEMPLATE, DEFAULT_TEMPLATE, pickRole } from "./outreachDraft";

const profile = {
  full_name: "Sam Lee",
  headline: "Software engineer",
  linkedin_url: "https://linkedin.com/in/sam",
  github_url: "",
  portfolio_url: "https://sam.dev",
};
const vars = { first_name: "Ada", company: "Acme <Labs>", one_liner: "APIs for robots", role: "Founding Engineer" };

describe("buildDraft", () => {
  it("fills every placeholder in subject and body", () => {
    const draft = buildDraft({
      subject: "Hi {first_name}, {role} at {company}",
      body: "Hi {first_name},\n\nI love {one_liner}.",
      vars,
      profile,
      pixelUrl: null,
    });
    expect(draft.subject).toBe("Hi Ada, Founding Engineer at Acme <Labs>");
    expect(draft.text).toContain("Hi Ada,");
    expect(draft.text).toContain("I love APIs for robots.");
    expect(draft.html).not.toContain("{");
  });

  it("escapes HTML in variables and keeps line breaks", () => {
    const draft = buildDraft({ subject: "x", body: "At {company}\nline two", vars, profile, pixelUrl: null });
    expect(draft.html).toContain("Acme &lt;Labs&gt;");
    expect(draft.html).toContain("<br>");
  });

  it("adds a signature with only the links that are filled, in order", () => {
    const draft = buildDraft({ subject: "x", body: "Hello", vars, profile, pixelUrl: null });
    expect(draft.text).toMatch(/Sam Lee\nSoftware engineer\nLinkedIn: https:\/\/linkedin.com\/in\/sam\nPortfolio: https:\/\/sam.dev$/);
    expect(draft.text).not.toContain("GitHub");
    const linkedin = draft.html.indexOf(">LinkedIn<");
    const portfolio = draft.html.indexOf(">Portfolio<");
    expect(linkedin).toBeGreaterThan(-1);
    expect(portfolio).toBeGreaterThan(linkedin);
    expect(draft.html).toContain('href="https://sam.dev"');
  });

  it("puts the tracking image only in the HTML, at the end", () => {
    const draft = buildDraft({ subject: "x", body: "Hello", vars, profile, pixelUrl: "https://px.example/p?id=1" });
    expect(draft.html.trimEnd()).toMatch(/<img src="https:\/\/px.example\/p\?id=1" width="1" height="1" alt="" style="[^"]*" \/>$/);
    expect(draft.text).not.toContain("px.example");
  });

  it("ships a short default template that uses the placeholders", () => {
    expect(DEFAULT_TEMPLATE.subject).toContain("{company}");
    expect(DEFAULT_TEMPLATE.body).toContain("{first_name}");
  });
});

describe("pickRole", () => {
  it("uses the first engineering role from the YC page, else a generic title", () => {
    expect(pickRole([{ title: "Head of Sales", location: "", url: "" }, { title: "Founding Engineer (Remote)", location: "", url: "" }])).toBe("Founding Engineer");
    expect(pickRole([{ title: "Designer", location: "", url: "" }])).toBe("Software Engineer");
    expect(pickRole(null)).toBe("Software Engineer");
  });
});

describe("consultancy intro", () => {
  it("names the best open role when there is one", () => {
    const vars = consultancyDraftVars({ name: "HiQ", pitch: "HiQ Leap for new graduates" }, "Junior .NET developer");
    const draft = buildDraft({ ...CONSULTANCY_TEMPLATE, vars, profile, pixelUrl: null });
    expect(draft.subject).toBe("Junior developer interested in HiQ");
    expect(draft.text).toContain("I saw your Junior .NET developer role");
    expect(draft.text).not.toContain("()");
  });

  it("falls back to the firm's programme, then to an open application", () => {
    const withPitch = buildDraft({ ...CONSULTANCY_TEMPLATE, vars: consultancyDraftVars({ name: "Tieto", pitch: "the graduate programme" }, null), profile, pixelUrl: null });
    expect(withPitch.text).toContain("especially the graduate programme");
    const bare = buildDraft({ ...CONSULTANCY_TEMPLATE, vars: consultancyDraftVars({ name: "CGI" }, null), profile, pixelUrl: null });
    expect(bare.text).toContain("junior or graduate consultant roles");
    expect(bare.text).not.toMatch(/undefined|\{|\}/);
  });
});

describe("buildDraft with an incomplete profile", () => {
  const empty = { full_name: "", headline: "", linkedin_url: "", github_url: "", portfolio_url: "" };
  const vars = { first_name: "", company: "AFRY", one_liner: "I'm open to junior roles.", role: "junior consultant" };

  it("promises no links when there are none, and doesn't end on a dangling sign-off", () => {
    const draft = buildDraft({ ...CONSULTANCY_TEMPLATE, vars, profile: empty, pixelUrl: null });
    expect(draft.text).not.toMatch(/linked below/i);
    expect(draft.text).toContain("Would you have 15 minutes for a call");
    expect(draft.text.trim().endsWith("Thanks,")).toBe(false);
    expect(draft.text.trim().endsWith("Thanks.")).toBe(true);
  });

  it("keeps the promise and the sign-off when the links and name are there", () => {
    const draft = buildDraft({
      ...CONSULTANCY_TEMPLATE,
      vars,
      profile: { ...empty, full_name: "Tejas Barla", portfolio_url: "https://tejas.dev" },
      pixelUrl: null,
    });
    expect(draft.text).toMatch(/linked below/);
    expect(draft.text).toContain("Thanks,\n\nTejas Barla");
    expect(draft.text).toContain("Portfolio: https://tejas.dev");
  });
});
