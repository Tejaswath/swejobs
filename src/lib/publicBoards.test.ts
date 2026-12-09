import { describe, expect, it } from "vitest";

import { publicBoardVia } from "./publicBoards";

describe("publicBoardVia", () => {
  it("names the public board and links back to the ad", () => {
    expect(publicBoardVia({ source_provider: "arbeitnow", source_url: "https://www.arbeitnow.com/jobs/x" })).toEqual({
      label: "Arbeitnow",
      href: "https://www.arbeitnow.com/jobs/x",
    });
    expect(publicBoardVia({ source_provider: "nav", source_url: null })?.label).toBe("NAV Arbeidsplassen");
  });

  it("is empty for company boards and JobTech", () => {
    expect(publicBoardVia({ source_provider: "teamtailor", source_url: "https://x" })).toBeNull();
    expect(publicBoardVia({ source_provider: "jobtech", source_url: "https://x" })).toBeNull();
  });
});
