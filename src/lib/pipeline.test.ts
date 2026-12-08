import { describe, expect, it } from "vitest";

import { PIPELINE_STAGES, countByStage, isTypingTarget, quickStats, stageForStatus } from "@/lib/pipeline";

describe("stageForStatus", () => {
  it("groups statuses into pipeline stages", () => {
    expect(stageForStatus("applied")).toBe("applied");
    expect(stageForStatus("oa")).toBe("interviewing");
    expect(stageForStatus("interviewing")).toBe("interviewing");
    expect(stageForStatus("offer")).toBe("offer");
    expect(stageForStatus("rejected")).toBe("closed");
    expect(stageForStatus("withdrawn")).toBe("closed");
  });

  it("treats unknown statuses as applied", () => {
    expect(stageForStatus("ghosted")).toBe("applied");
  });
});

describe("countByStage", () => {
  it("counts applications per stage plus saved roles", () => {
    const counts = countByStage([{ status: "applied" }, { status: "oa" }, { status: "interviewing" }, { status: "rejected" }], 3);
    expect(counts).toEqual({ all: 4, saved: 3, applied: 1, interviewing: 2, offer: 0, closed: 1 });
  });

  it("lists stages in pipeline order", () => {
    expect(PIPELINE_STAGES.map((stage) => stage.id)).toEqual(["all", "saved", "applied", "interviewing", "offer", "closed"]);
  });
});

describe("quickStats", () => {
  // Wednesday 9 Dec 2026, local time
  const now = new Date(2026, 11, 9, 15, 0, 0);
  const at = (y: number, m: number, d: number, h = 10) => new Date(y, m, d, h).toISOString();

  it("counts today, this week (from Monday) and interviews", () => {
    const stats = quickStats(
      [
        { status: "applied", applied_at: at(2026, 11, 9) },
        { status: "applied", applied_at: at(2026, 11, 7) }, // Monday
        { status: "interviewing", applied_at: at(2026, 11, 6) }, // Sunday, last week
        { status: "oa", applied_at: at(2026, 10, 20) },
      ],
      now,
    );
    expect(stats).toEqual({ appliedToday: 1, appliedThisWeek: 2, interviews: 2 });
  });

  it("ignores unparseable dates", () => {
    expect(quickStats([{ status: "applied", applied_at: "nope" }], now)).toEqual({ appliedToday: 0, appliedThisWeek: 0, interviews: 0 });
  });
});

describe("isTypingTarget", () => {
  it("recognises form fields and editable content", () => {
    expect(isTypingTarget(document.createElement("input"))).toBe(true);
    expect(isTypingTarget(document.createElement("textarea"))).toBe(true);
    expect(isTypingTarget(document.createElement("select"))).toBe(true);
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    expect(isTypingTarget(editable)).toBe(true);
    expect(isTypingTarget(document.createElement("button"))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
