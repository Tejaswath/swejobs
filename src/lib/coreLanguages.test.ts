import { describe, expect, it } from "vitest";

import { missingCoreLanguages } from "@/lib/coreLanguages";

const cv = "Languages: Python, SQL, TypeScript. FastAPI, React.";

describe("missingCoreLanguages", () => {
  it("lists the job's languages when the CV has none of them", () => {
    expect(missingCoreLanguages(["c#", ".net", "azure"], cv)).toEqual(["c#"]);
    expect(missingCoreLanguages(["java", "kotlin", "aws"], cv)).toEqual(["java", "kotlin"]);
  });

  it("is empty when the CV has at least one, since ads often list alternatives", () => {
    expect(missingCoreLanguages(["java", "python", "go"], cv)).toEqual([]);
    expect(missingCoreLanguages(["javascript"], cv)).toEqual([]);
  });

  it("is empty when the job names no language or there is no CV", () => {
    expect(missingCoreLanguages(["docker", "aws"], cv)).toEqual([]);
    expect(missingCoreLanguages(["c#"], "")).toEqual([]);
  });

  it("does not take java from javascript", () => {
    expect(missingCoreLanguages(["java"], "JavaScript, C")).toEqual(["java"]);
  });
});
