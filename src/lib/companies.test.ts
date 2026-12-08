import { describe, expect, it } from "vitest";

import { buildCompanyDirectory, careersUrl, cleanCompanyName, countByCompany, isConsultancy } from "./companies";
import type { CompanyRegistryEntry } from "./companyRegistry";

const entry = (overrides: Partial<CompanyRegistryEntry>): CompanyRegistryEntry => ({
  company_canonical: "x",
  display_name: "X",
  priority_tier: "B",
  category: "product",
  status: "connected",
  provider: null,
  provider_identifier: null,
  provider_order: [],
  markets: [],
  notes: "",
  ...overrides,
});

describe("careersUrl", () => {
  it("prefers an explicit career page", () => {
    expect(careersUrl(entry({ career_page_url: "https://jobs.example.com", provider: "lever", provider_identifier: "x" }))).toBe(
      "https://jobs.example.com",
    );
  });

  it("builds the public board for each ATS", () => {
    expect(careersUrl(entry({ provider: "lever", provider_identifier: "netlight" }))).toBe("https://jobs.lever.co/netlight");
    expect(careersUrl(entry({ provider: "greenhouse", provider_identifier: "rebtel" }))).toBe("https://job-boards.greenhouse.io/rebtel");
    expect(careersUrl(entry({ provider: "ashby", provider_identifier: "legora" }))).toBe("https://jobs.ashbyhq.com/legora");
    expect(careersUrl(entry({ provider: "smartrecruiters", provider_identifier: "afry" }))).toBe(
      "https://jobs.smartrecruiters.com/afry",
    );
    expect(careersUrl(entry({ provider: "teamtailor", provider_identifier: "https://kambi.teamtailor.com/" }))).toBe(
      "https://kambi.teamtailor.com/",
    );
  });

  it("returns null when nothing is known", () => {
    expect(careersUrl(entry({}))).toBeNull();
  });
});

describe("countByCompany", () => {
  it("counts rows per normalised company key and skips blanks", () => {
    const counts = countByCompany([
      { company_canonical: "Legora", employer_name: "Legora AB" },
      { company_canonical: "legora", employer_name: null },
      { company_canonical: null, employer_name: "Acme Konsult AB" },
      { company_canonical: null, employer_name: null },
    ]);
    expect(counts.get("legora")).toEqual({ count: 2, name: "Legora" });
    expect(counts.get("acme konsult")).toEqual({ count: 1, name: "Acme Konsult AB" });
    expect(counts.size).toBe(2);
  });
});

describe("buildCompanyDirectory", () => {
  const registry = [
    entry({ company_canonical: "legora", display_name: "Legora", provider: "ashby", provider_identifier: "legora" }),
    entry({ company_canonical: "afry", display_name: "AFRY", category: "consultancy", status: "connected_jobtech" }),
  ];

  it("merges registry companies with employers that only appear in the feed, busiest first", () => {
    const counts = countByCompany([
      { company_canonical: "legora", employer_name: "Legora" },
      { company_canonical: null, employer_name: "Acme Konsult AB" },
      { company_canonical: null, employer_name: "Acme Konsult AB" },
      { company_canonical: null, employer_name: "Acme Konsult AB" },
    ]);
    const directory = buildCompanyDirectory(registry, counts);
    expect(directory.map((company) => [company.name, company.openRoles])).toEqual([
      ["Acme Konsult", 3],
      ["Legora", 1],
      ["AFRY", 0],
    ]);
    expect(directory[1]).toMatchObject({ direct: true, careersUrl: "https://jobs.ashbyhq.com/legora" });
    expect(directory[0]).toMatchObject({ name: "Acme Konsult", direct: false, careersUrl: null, consultancy: true });
  });
});

describe("isConsultancy", () => {
  it("uses the registry category, then common Swedish consultancy name patterns", () => {
    expect(isConsultancy("product", "Spotify")).toBe(false);
    expect(isConsultancy("consultancy", "Netlight")).toBe(true);
    expect(isConsultancy(null, "Acme Konsult AB")).toBe(true);
    expect(isConsultancy(null, "Bemanning & Rekrytering Sverige")).toBe(true);
  });
});

describe("cleanCompanyName", () => {
  it("drops Swedish legal suffixes but keeps the brand", () => {
    expect(cleanCompanyName("Academic Work Sweden AB")).toBe("Academic Work");
    expect(cleanCompanyName("Hitachi Energy Sweden AB")).toBe("Hitachi Energy");
    expect(cleanCompanyName("Telefonaktiebolaget LM Ericsson (publ)")).toBe("Telefonaktiebolaget LM Ericsson");
    expect(cleanCompanyName("Bertrandt Sverige AB")).toBe("Bertrandt");
    expect(cleanCompanyName("AB Volvo")).toBe("AB Volvo");
    expect(cleanCompanyName("Sweden AB")).toBe("Sweden AB");
  });
});
