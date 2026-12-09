import { describe, expect, it } from "vitest";

import { stackFromTags } from "./jobStack";

describe("stackFromTags", () => {
  it("keeps technologies and drops role-family tags", () => {
    expect(stackFromTags(["software_engineering", "python", "backend", "aws", "full_stack", "react", "security"])).toEqual([
      "python",
      "aws",
      "react",
    ]);
  });

  it("dedupes and keeps the original order", () => {
    expect(stackFromTags(["java", "Java", "sql"])).toEqual(["java", "sql"]);
  });
});
