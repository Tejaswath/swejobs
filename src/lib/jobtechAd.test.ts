import { describe, expect, it } from "vitest";

import { jobReference, parseJobtechApplication } from "./jobtechAd";

describe("parseJobtechApplication", () => {
  it("reads how the employer wants applications", () => {
    expect(
      parseJobtechApplication({ application_details: { email: " Application@SPAZA.se ", url: null, reference: "  ", via_af: false } }),
    ).toEqual({ email: "application@spaza.se", url: null, reference: null });
    expect(parseJobtechApplication({ application_details: { url: "https://acme.teamtailor.com/jobs/1", reference: "REF-9" } })).toEqual({
      email: null,
      url: "https://acme.teamtailor.com/jobs/1",
      reference: "REF-9",
    });
  });

  it("ignores broken addresses and odd shapes", () => {
    expect(parseJobtechApplication({ application_details: { email: "not an email" } }).email).toBeNull();
    expect(parseJobtechApplication(null)).toEqual({ email: null, url: null, reference: null });
    expect(parseJobtechApplication({ application_details: "x" })).toEqual({ email: null, url: null, reference: null });
  });
});

describe("jobReference", () => {
  it("prefers the employer's own reference", () => {
    expect(jobReference({ id: 5, source_name: "jobtech", source_url: "" }, { email: null, url: null, reference: "REF-77" })).toBe("Ref. REF-77");
  });

  it("quotes the Platsbanken ad for JobTech roles", () => {
    expect(jobReference({ id: 31808164, source_name: "jobtech", source_url: "" }, null)).toBe("Platsbanken ad 31808164");
  });

  it("reads job IDs from ATS links", () => {
    const cases: Record<string, string> = {
      "https://jobs.ericsson.com/careers/job-invite/790944/": "Job ID 790944",
      "https://jobs.ericsson.com/job-invite/790944/": "Job ID 790944",
      "https://arm.wd1.myworkdayjobs.com/en-US/Careers/job/Sweden-Lund/Graduate-Engineer_R12345": "Job ID R12345",
      "https://x.wd3.myworkdayjobs.com/x/job/Lund/Dev_JR-00123-1": "Job ID JR-00123-1",
      "https://boards.greenhouse.io/acme/jobs/4567890": "Job ID 4567890",
      "https://job-boards.greenhouse.io/acme/jobs/4567890?gh_src=x": "Job ID 4567890",
      "https://career.acme.se/jobs/6123456-junior-developer": "Job ID 6123456",
      "https://jobs.smartrecruiters.com/Acme/744000012345678-developer": "Job ID 744000012345678",
    };
    for (const [url, expected] of Object.entries(cases)) {
      expect(jobReference({ id: 1, source_name: "ats", source_url: url }, null)).toBe(expected);
    }
  });

  it("gives nothing for links without a readable ID", () => {
    expect(jobReference({ id: 1, source_name: "ashby", source_url: "https://jobs.ashbyhq.com/legora/62ee78da-c4ce-490c-a97c-43a019730df6" }, null)).toBeNull();
    expect(jobReference({ id: 1, source_name: "ashby", source_url: null }, null)).toBeNull();
  });
});
