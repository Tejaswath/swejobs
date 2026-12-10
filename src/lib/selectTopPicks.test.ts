import { describe, expect, it } from "vitest";

import { compareForOwner, selectTopPicks } from "@/lib/ownerRanking";
import { buildTaste } from "@/lib/taste";

const grad = (id: number, company: string) => ({
  id,
  headline: "Graduate Engineer",
  employer_name: company,
  company_canonical: company.toLowerCase(),
  is_grad_program: true,
  career_stage: "graduate",
});

describe("selectTopPicks", () => {
  it("shows at most two roles per company so one employer can't fill the row", () => {
    const jobs = [grad(1, "Ericsson"), grad(2, "Ericsson"), grad(3, "Ericsson"), grad(4, "Arm"), grad(5, "Ericsson")];
    expect(selectTopPicks(jobs, { limit: 6 }).map((job) => job.id)).toEqual([1, 2, 4]);
  });

  it("never features a role you may not be able to apply to (Swedish ad, defence work)", () => {
    const swedish = { ...grad(1, "AFRY"), reason_codes: ["lang:sv"] };
    const defence = { ...grad(2, "Saab"), reason_codes: ["check:clearance"] };
    const clean = { ...grad(3, "Arm"), reason_codes: ["language_matched"] };
    expect(selectTopPicks([swedish, defence, clean], { limit: 6 }).map((job) => job.id)).toEqual([3]);
  });

  it("skips roles already applied to", () => {
    expect(selectTopPicks([grad(1, "Arm"), grad(2, "Saab")], { limit: 6, exclude: new Set([1]) }).map((job) => job.id)).toEqual([2]);
  });
});

describe("selectTopPicks with a taste", () => {
  it("adds your kind of role to the picks and ranks it with the rest", () => {
    const taste = buildTaste([], new Date("2026-12-10T12:00:00Z"));
    const solutions = { id: 9, headline: "Solutions Engineer Associate", employer_name: "Acme Labs", company_canonical: "acme labs", career_stage: "junior" };
    const plain = { id: 10, headline: "Backend Developer", employer_name: "Acme", company_canonical: "acme", career_stage: "junior" };
    expect(selectTopPicks([plain, solutions], { limit: 6 }).map((job) => job.id)).toEqual([]);
    expect(selectTopPicks([plain, solutions], { limit: 6, taste }).map((job) => job.id)).toEqual([9]);
  });
});

describe("compareForOwner with a taste", () => {
  it("puts roles of a kind you keep hiding after the rest", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    const taste = buildTaste(
      [
        { kind: "hide", title: "QA Engineer", employer: null, at: now },
        { kind: "hide", title: "Test Engineer", employer: null, at: now },
      ],
      now,
    );
    const qa = { id: 1, headline: "Junior QA Engineer", career_stage: "junior" };
    const dev = { id: 2, headline: "Junior Developer", career_stage: "junior" };
    expect([qa, dev].sort((a, b) => compareForOwner(a, b, taste)).map((job) => job.id)).toEqual([2, 1]);
    expect([qa, dev].sort((a, b) => compareForOwner(a, b)).map((job) => job.id)).toEqual([1, 2]);
  });
});
