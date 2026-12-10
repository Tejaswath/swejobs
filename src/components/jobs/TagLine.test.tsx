import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TagLine } from "@/components/jobs/TagLine";

describe("TagLine", () => {
  it("renders tags as plain text joined by dots, not pills", () => {
    const { container } = render(
      <TagLine tags={[{ key: "grad", label: "Graduate" }, { key: "exp", label: "No experience" }, { key: "visa", label: "Sponsors visa", tone: "sponsor" }]} />,
    );
    expect(container).toHaveTextContent("Graduate·No experience·Sponsors visa");
    expect(screen.getByText("Graduate").className).not.toMatch(/border|rounded|bg-/);
  });

  it("keeps each dot with the tag before it, so a wrapped line never starts with a dot", () => {
    render(<TagLine tags={[{ key: "a", label: "Graduate programme" }, { key: "b", label: "No experience" }]} />);
    const first = screen.getByText("Graduate programme").parentElement!;
    expect(first.className).toContain("whitespace-nowrap");
    expect(first).toHaveTextContent(/^Graduate programme\s*·$/);
    expect(screen.getByText("No experience").parentElement).toHaveTextContent(/^No experience$/);
  });

  it("colours only the first coloured tag", () => {
    render(
      <TagLine tags={[{ key: "visa", label: "Sponsors visa", tone: "sponsor" }, { key: "deadline", label: "Closes Fri", tone: "soon" }]} />,
    );
    expect(screen.getByText("Sponsors visa").className).toContain("text-success");
    expect(screen.getByText("Closes Fri").className).not.toContain("text-warning");
  });

  it("uses amber for a closing-soon tag when nothing else is coloured", () => {
    render(<TagLine tags={[{ key: "level", label: "Junior" }, { key: "deadline", label: "Closes Fri", tone: "soon" }]} />);
    expect(screen.getByText("Closes Fri").className).toContain("text-warning");
  });

  it("marks unsure 'Check' tags with a dotted underline and keeps their explanation", () => {
    render(<TagLine tags={[{ key: "lang:sv", label: "Check: may need Swedish", tone: "check", title: "The ad is written in Swedish." }]} />);
    const tag = screen.getByText("Check: may need Swedish");
    expect(tag).toHaveAttribute("title", "The ad is written in Swedish.");
    expect(tag.className).toContain("decoration-dotted");
  });

  it("renders nothing for no tags", () => {
    const { container } = render(<TagLine tags={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
