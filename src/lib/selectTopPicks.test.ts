import { describe, expect, it } from "vitest";

import { selectTopPicks } from "@/lib/ownerRanking";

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

  it("skips roles already applied to", () => {
    expect(selectTopPicks([grad(1, "Arm"), grad(2, "Saab")], { limit: 6, exclude: new Set([1]) }).map((job) => job.id)).toEqual([2]);
  });
});
