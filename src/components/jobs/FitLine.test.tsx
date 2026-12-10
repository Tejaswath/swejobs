import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { fitSentence, type FitSummary } from "@/lib/fitSummary";

import { FitLine } from "./FitLine";

describe("FitLine", () => {
  it("reads as one sentence: verdict, reasons, then what's missing in mono", () => {
    const summary: FitSummary = { label: "Good fit", tone: "good", reasons: ["title matches", "3 of your skills"], missing: ["playwright", "ci"] };
    render(<FitLine summary={summary} />);
    const line = screen.getByTestId("fit-line");
    expect(line.textContent).toBe(fitSentence(summary));
    expect(screen.getByText("Good fit").className).toContain("text-success");
    expect(screen.getByText("playwright, ci").className).toContain("font-mono");
  });

  it("keeps a stretch calm: amber, not red", () => {
    render(<FitLine summary={{ label: "Stretch", tone: "stretch", reasons: [], missing: [] }} />);
    expect(screen.getByTestId("fit-line").textContent).toBe("Stretch.");
    expect(screen.getByText("Stretch").className).toContain("text-warning");
  });
});
