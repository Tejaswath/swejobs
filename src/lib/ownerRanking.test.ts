import { describe, expect, it } from "vitest";
import { compareForOwner } from "@/lib/ownerRanking";

const job = (id: string, extra: Record<string, unknown>) => ({ id, headline: "Software Engineer", career_stage: "junior", ...extra });

describe("compareForOwner", () => {
  it("puts no-sponsorship last, then experience, country and visa tier", () => {
    const rows = [
      job("no-visa-grad", { career_stage: "graduate", reason_codes: ["visa:no"] }),
      job("dk-junior", { reason_codes: ["country:DK"] }),
      job("se-junior-unknown", { reason_codes: ["country:SE"] }),
      job("se-junior-likely", { reason_codes: ["country:SE"], lang: "en" }),
      job("se-grad", { career_stage: "graduate" }),
      job("abroad-grad", { career_stage: "graduate", reason_codes: ["country:XX", "visa:sponsor"] }),
    ];
    expect([...rows].sort(compareForOwner).map((row) => row.id)).toEqual([
      "se-grad",
      "abroad-grad",
      "se-junior-likely",
      "se-junior-unknown",
      "dk-junior",
      "no-visa-grad",
    ]);
  });
});
