import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { JobDescriptionPanel } from "./JobDescriptionPanel";

const AD = [
  "We build payments infrastructure.",
  "",
  "Your profile",
  "• Python or Go",
  "• Curious about distributed systems",
  "",
  "About us",
  "Founded in 2012, we are 300 people across four offices.",
].join("\n");

describe("JobDescriptionPanel", () => {
  it("reads like an article: sentence-case headings and real bullet lists", () => {
    render(<JobDescriptionPanel description={AD} />);
    const heading = screen.getByRole("heading", { name: "Your profile" });
    expect(heading.className).not.toContain("uppercase");
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Python or Go", "Curious about distributed systems"]);
  });

  it("tucks company boilerplate behind a disclosure", () => {
    render(<JobDescriptionPanel description={AD} />);
    expect(screen.queryByText(/Founded in 2012/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /About the company/ }));
    expect(screen.getByText(/Founded in 2012/)).toBeInTheDocument();
  });
});
