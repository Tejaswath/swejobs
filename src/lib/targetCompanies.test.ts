import { describe, expect, it } from "vitest";
import {
  EMPTY_SCOPE,
  SECTORS,
  loadCompanyScope,
  passesCompanyScope,
  saveCompanyScope,
  TARGET_COMPANIES,
  handCheckCompanies,
  sectorLabel,
  targetCompanyFor,
} from "@/lib/targetCompanies";

describe("targetCompanyFor", () => {
  it("matches the pipeline's company key", () => {
    expect(targetCompanyFor({ company_canonical: "legora" })?.name).toBe("Legora");
  });

  it("matches a longer legal name that starts with the key", () => {
    expect(targetCompanyFor({ company_canonical: "naturalcycles nordic" })?.name).toBe("Natural Cycles");
    expect(targetCompanyFor({ employer_name: "RaySearch Laboratories AB" })?.name).toBe("RaySearch");
  });

  it("does not match a different company that only shares a word", () => {
    expect(targetCompanyFor({ company_canonical: "flowers and plants" })).toBeNull();
    expect(targetCompanyFor({ company_canonical: "sopra steria" })).toBeNull();
    expect(targetCompanyFor({})).toBeNull();
  });
});

describe("company data", () => {
  it("uses only known sectors and unique keys", () => {
    const known = new Set(SECTORS.map((sector) => sector.key));
    const keys = new Set<string>();
    for (const company of TARGET_COMPANIES) {
      expect(company.sectors.length).toBeGreaterThan(0);
      for (const sector of company.sectors) expect(known.has(sector)).toBe(true);
      expect(keys.has(company.key)).toBe(false);
      keys.add(company.key);
      expect(company.careersUrl).toMatch(/^https:\/\//);
    }
  });

  it("lists companies without a feed for checking by hand, Sweden first", () => {
    const list = handCheckCompanies();
    expect(list.length).toBeGreaterThan(5);
    expect(list.every((company) => !company.tracked)).toBe(true);
    expect(list[0].country).toBe("SE");
  });

  it("labels sectors", () => {
    expect(sectorLabel("space_quantum")).toBe("Space & quantum");
  });
});

describe("company scope filter", () => {
  const legora = { company_canonical: "legora" };
  const corti = { company_canonical: "corti" };
  const other = { company_canonical: "sopra steria" };

  it("lets everything through by default", () => {
    expect(passesCompanyScope(other, EMPTY_SCOPE)).toBe(true);
  });

  it("My companies keeps only target companies", () => {
    const scope = { mine: true, sectors: [] };
    expect(passesCompanyScope(legora, scope)).toBe(true);
    expect(passesCompanyScope(other, scope)).toBe(false);
  });

  it("a sector keeps target companies in that sector", () => {
    const scope = { mine: false, sectors: ["health" as const] };
    expect(passesCompanyScope(corti, scope)).toBe(true);
    expect(passesCompanyScope(legora, scope)).toBe(false);
    expect(passesCompanyScope(other, scope)).toBe(false);
  });

  it("saves and loads, ignoring unknown sectors", () => {
    const store = new Map<string, string>();
    const kv = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };
    expect(loadCompanyScope(kv)).toEqual(EMPTY_SCOPE);
    saveCompanyScope(kv, { mine: true, sectors: ["ai"] });
    expect(loadCompanyScope(kv)).toEqual({ mine: true, sectors: ["ai"] });
    store.set("swejobs.explore.companies.v1", JSON.stringify({ mine: false, sectors: ["ai", "crypto"] }));
    expect(loadCompanyScope(kv)).toEqual({ mine: false, sectors: ["ai"] });
  });
});

describe("abroad lane companies", () => {
  it("labels the European AI labs and Audi F1 by sector", () => {
    expect(targetCompanyFor({ company_canonical: "deepl" })?.sectors).toEqual(["ai"]);
    expect(targetCompanyFor({ company_canonical: "hugging face" })?.name).toBe("Hugging Face");
    expect(targetCompanyFor({ company_canonical: "audi f1" })?.sectors).toEqual(["sports_motorsport"]);
  });
});

describe("F1 teams without a readable board", () => {
  it("are listed to check by hand, after the Nordic companies", () => {
    const list = handCheckCompanies();
    const names = list.map((company) => company.name);
    for (const team of ["Mercedes-AMG F1", "Red Bull Racing", "McLaren", "Williams Racing", "Aston Martin F1", "Haas F1", "Racing Bulls"]) {
      expect(names).toContain(team);
    }
    expect(list.findIndex((company) => company.country === "XX")).toBeGreaterThan(
      list.map((company) => company.country).lastIndexOf("SE"),
    );
  });
});
