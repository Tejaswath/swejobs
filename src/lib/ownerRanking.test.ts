import { describe, expect, it } from "vitest";
import { compareForOwner } from "@/lib/ownerRanking";

const job = (id: string, extra: Record<string, unknown>) => ({ id, headline: "Software Engineer", career_stage: "junior", ...extra });

describe("compareForOwner", () => {
  it("puts no-sponsorship last and top picks first, then experience, country and visa tier", () => {
    const rows = [
      job("no-visa-grad", { career_stage: "graduate", reason_codes: ["visa:no"] }),
      job("dk-junior", { reason_codes: ["country:DK"] }),
      job("se-junior-unknown", { reason_codes: ["country:SE"] }),
      job("se-junior-likely", { reason_codes: ["country:SE"], lang: "en" }),
      job("se-grad", { career_stage: "graduate" }),
      job("abroad-grad", { career_stage: "graduate", reason_codes: ["country:XX", "visa:sponsor"] }),
    ];
    expect([...rows].sort(compareForOwner).map((row) => row.id)).toEqual([
      "abroad-grad", // sponsors visa: a top pick
      "se-grad",
      "se-junior-likely",
      "se-junior-unknown",
      "dk-junior",
      "no-visa-grad",
    ]);
  });

  it("puts top picks first: a junior role at a target company before a plain no-experience role", () => {
    const rows = [
      job("plain-no-experience", { years_required_min: 0, career_stage: "unknown" }),
      job("legora-junior", { company_canonical: "legora", employer_name: "Legora" }),
    ];
    expect([...rows].sort(compareForOwner).map((row) => row.id)).toEqual(["legora-junior", "plain-no-experience"]);
  });
});
