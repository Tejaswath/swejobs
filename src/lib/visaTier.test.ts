import { describe, expect, it } from "vitest";
import { jobVisa, visaRank } from "@/lib/visaTier";

const base = { lang: "sv", swedish_required: false, citizenship_required: false, security_clearance_required: false };

describe("jobVisa", () => {
  it("is Sponsors when the ad offers sponsorship", () => {
    expect(jobVisa({ ...base, reason_codes: ["visa:sponsor"] }).tier).toBe("sponsor");
  });

  it("is Sponsors when the company is on the register for the job's country", () => {
    const visa = jobVisa({ ...base, company_canonical: "corti", reason_codes: ["country:DK"] });
    expect(visa.tier).toBe("sponsor");
    expect(visa.sourceUrl).toMatch(/nyidanmark\.dk/);
  });

  it("ignores a register from another country", () => {
    expect(jobVisa({ ...base, company_canonical: "corti", reason_codes: ["country:SE"] }).tier).toBe("unknown");
  });

  it("is Likely for an English ad without a Swedish requirement, or relocation help", () => {
    expect(jobVisa({ ...base, lang: "en" }).tier).toBe("likely");
    expect(jobVisa({ ...base, reason_codes: ["visa:relocation"] }).tier).toBe("likely");
    expect(jobVisa({ ...base, lang: "en", swedish_required: true }).tier).toBe("unknown");
  });

  it("shows a badge for relocation help but not for English alone, which most ads are", () => {
    expect(jobVisa({ ...base, reason_codes: ["visa:relocation"] }).label).toBe("Likely sponsors");
    expect(jobVisa({ ...base, lang: "en" }).label).toBeNull();
  });

  it("is No when the ad says so or needs citizenship or clearance, even at a sponsor", () => {
    expect(jobVisa({ ...base, company_canonical: "corti", reason_codes: ["country:DK", "visa:no"] }).tier).toBe("no");
    expect(jobVisa({ ...base, lang: "en", citizenship_required: true }).tier).toBe("no");
    expect(jobVisa({ ...base, security_clearance_required: true }).tier).toBe("no");
  });

  it("ranks Sponsors, Likely, Unknown, No", () => {
    expect(["no", "unknown", "sponsor", "likely"].sort((a, b) => visaRank(a as never) - visaRank(b as never))).toEqual([
      "sponsor",
      "likely",
      "unknown",
      "no",
    ]);
  });
});
