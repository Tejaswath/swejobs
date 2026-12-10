import { describe, expect, it } from "vitest";

import { countryRank, DEFAULT_COUNTRIES, jobCountry, loadCountries, saveCountries, toggleCountry, whereLabel } from "./jobCountry";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

describe("jobCountry", () => {
  it("reads the pipeline's country code", () => {
    expect(jobCountry({ reason_codes: ["role_family_matched", "country:DK"] })).toBe("DK");
    expect(jobCountry({ reason_codes: ["country:XX"] })).toBe("XX");
  });

  it("treats jobs without a code as Swedish", () => {
    expect(jobCountry({ reason_codes: ["role_family_matched"] })).toBe("SE");
    expect(jobCountry({})).toBe("SE");
    expect(jobCountry({ reason_codes: ["country:US"] })).toBe("SE");
  });

  it("ranks Sweden, Denmark, Norway, Finland, then abroad", () => {
    const ranks = ["SE", "DK", "NO", "FI", "XX"].map((code) => countryRank({ reason_codes: [`country:${code}`] }));
    expect(ranks).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("country selection", () => {
  it("defaults to the four Nordic countries, without abroad", () => {
    expect(loadCountries(memoryStorage())).toEqual(DEFAULT_COUNTRIES);
    expect(DEFAULT_COUNTRIES).not.toContain("XX");
  });

  it("saves and restores in priority order, ignoring junk", () => {
    const storage = memoryStorage();
    saveCountries(storage, ["FI", "SE"]);
    expect(loadCountries(storage)).toEqual(["SE", "FI"]);
    storage.setItem("swejobs.explore.countries.v1", JSON.stringify(["ZZ", 3]));
    expect(loadCountries(storage)).toEqual(DEFAULT_COUNTRIES);
  });

  it("toggles a country but never empties the selection", () => {
    expect(toggleCountry(["SE", "DK"], "DK")).toEqual(["SE"]);
    expect(toggleCountry(["SE"], "XX")).toEqual(["SE", "XX"]);
    expect(toggleCountry(["SE"], "SE")).toEqual(["SE"]);
  });
});

describe("whereLabel", () => {
  it("names the first country and counts the rest", () => {
    expect(whereLabel(["SE", "DK", "NO", "FI"])).toBe("Sweden + 3");
    expect(whereLabel(["SE"])).toBe("Sweden");
    expect(whereLabel(["DK", "XX"])).toBe("Denmark + 1");
    expect(whereLabel(["XX"])).toBe("Abroad");
  });

  it("says Everywhere when every option is on", () => {
    expect(whereLabel(["SE", "DK", "NO", "FI", "XX"])).toBe("Everywhere");
  });
});
