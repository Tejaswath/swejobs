import { describe, expect, it } from "vitest";

import { PIPELINE_STAGES, countByStage, isTypingTarget, quickStats, stageForStatus } from "@/lib/pipeline";
import { groupForBoard, statusForDrop } from "@/lib/pipeline";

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

describe("groupForBoard", () => {
  const app = (id: string, status: string, updated: string) => ({ id, status, updated_at: updated });
  it("puts each application in its stage column, most recently updated first", () => {
    const columns = groupForBoard(
      [
        app("a", "applied", "2026-12-01T10:00:00Z"),
        app("b", "oa", "2026-12-03T10:00:00Z"),
        app("c", "applied", "2026-12-05T10:00:00Z"),
        app("d", "withdrawn", "2026-12-02T10:00:00Z"),
        app("e", "offer", "2026-12-04T10:00:00Z"),
      ],
      [{ id: 1, status: "saved" }, { id: 2, status: "applied" }],
    );
    expect(columns.applied.map((item) => item.id)).toEqual(["c", "a"]);
    expect(columns.interviewing.map((item) => item.id)).toEqual(["b"]);
    expect(columns.offer.map((item) => item.id)).toEqual(["e"]);
    expect(columns.closed.map((item) => item.id)).toEqual(["d"]);
    // A tracked job already in the pipeline is not shown again as saved.
    expect(columns.saved.map((item) => item.id)).toEqual([1]);
  });
});

describe("statusForDrop", () => {
  it("maps a column to the status a dropped application gets", () => {
    expect(statusForDrop("applied", "interviewing")).toBe("applied");
    expect(statusForDrop("interviewing", "applied")).toBe("interviewing");
    expect(statusForDrop("offer", "oa")).toBe("offer");
    expect(statusForDrop("closed", "applied")).toBe("rejected");
  });

  it("keeps the current status when dropped back into its own column", () => {
    expect(statusForDrop("interviewing", "oa")).toBe("oa");
    expect(statusForDrop("closed", "withdrawn")).toBe("withdrawn");
  });

  it("cannot drop an application into Saved", () => {
    expect(statusForDrop("saved", "applied")).toBeNull();
  });
});
