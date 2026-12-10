import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn", () => {
  it("keeps our custom font sizes next to a text colour", () => {
    expect(cn("text-micro", "text-primary")).toBe("text-micro text-primary");
    expect(cn("text-meta text-muted-foreground")).toBe("text-meta text-muted-foreground");
  });

  it("still lets a later size override an earlier one", () => {
    expect(cn("text-micro", "text-meta")).toBe("text-meta");
  });
});
