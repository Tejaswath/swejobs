import { describe, expect, it } from "vitest";

import cases from "../../tests/fixtures/same_place.json";
import { onePerPlace, placesIn, samePlace } from "@/lib/samePlace";

describe("places", () => {
  it.each(cases.places as [string | null, string[]][])("reads %s", (text, expected) => {
    expect(placesIn(text)).toEqual(expected);
  });

  it.each(cases.same as [string | null, string | null][])("%s is the same place as %s", (left, right) => {
    expect(samePlace(left, right)).toBe(true);
    expect(samePlace(right, left)).toBe(true);
  });

  it.each(cases.different as [string, string][])("%s is not the same place as %s", (left, right) => {
    expect(samePlace(left, right)).toBe(false);
    expect(samePlace(right, left)).toBe(false);
  });
});

describe("onePerPlace", () => {
  const job = (id: number, municipality: string | null, score = 0, key = "saab::engineer") => ({ id, municipality, score, key });
  const ids = (jobs: ReturnType<typeof job>[]) =>
    onePerPlace(jobs, (row) => row.key, (row) => row.score).map((row) => row.id);

  it("keeps the same title in each city", () => {
    expect(ids([job(1, "Stockholm"), job(2, "Linköping, SE")])).toEqual([1, 2]);
  });

  it("keeps the best copy of one job, in the first copy's position", () => {
    expect(ids([job(1, "Stockholm"), job(2, "Lund"), job(3, "Stockholm, SE", 5)])).toEqual([3, 2]);
  });

  it("does not let a copy without a city join two cities", () => {
    expect(ids([job(1, "Remote (Sweden)"), job(2, "Stockholm"), job(3, "Lund")])).toEqual([2, 3]);
  });

  it("keeps other jobs apart", () => {
    expect(ids([job(1, "Lund"), job(2, "Lund", 0, "axis::engineer")])).toEqual([1, 2]);
  });
});
