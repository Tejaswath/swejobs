import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { JobKeyFacts } from "./JobKeyFacts";

function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

describe("JobKeyFacts", () => {
  const base = {
    deadline: isoInDays(10),
    publishedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    location: "Solna",
    remote: false,
    language: "Swedish",
    experience: "No experience",
    employmentType: "Heltid",
    stack: ["python", "react", "aws"],
  };

  it("shows which public board a job came from, linked", () => {
    render(<JobKeyFacts {...base} via={{ label: "Arbeitnow", href: "https://www.arbeitnow.com/jobs/x" }} />);
    expect(screen.getByRole("link", { name: "Arbeitnow" })).toHaveAttribute("href", "https://www.arbeitnow.com/jobs/x");
  });

  it("lays out the facts a junior scans first as a definition list", () => {
    render(<JobKeyFacts {...base} />);
    const facts = screen.getByRole("list", { name: "Key facts" });
    for (const label of ["Deadline", "Posted", "Where", "Language", "Experience", "Type"]) {
      expect(within(facts).getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText("No experience")).toBeInTheDocument();
    expect(screen.getByText("Solna")).toBeInTheDocument();
  });

  it("shows the stack as quiet chips", () => {
    render(<JobKeyFacts {...base} />);
    const stack = screen.getByRole("list", { name: "Stack" });
    expect(within(stack).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["python", "react", "aws"]);
  });

  it("turns the deadline red only with 2 days or fewer left", () => {
    const { rerender } = render(<JobKeyFacts {...base} />);
    expect(screen.getByTestId("fact-deadline").className).not.toContain("text-danger");
    rerender(<JobKeyFacts {...base} deadline={isoInDays(1)} />);
    expect(screen.getByTestId("fact-deadline").className).toContain("text-danger");
  });

  it("says Remote and leaves out facts it does not know", () => {
    render(<JobKeyFacts {...base} remote experience={null} employmentType={null} stack={[]} />);
    expect(screen.getByTestId("fact-where")).toHaveTextContent("Remote · Solna");
    expect(screen.queryByText("Experience")).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Stack" })).not.toBeInTheDocument();
  });

  it("says when the ad's own deadline is earlier than the date the job board lists", () => {
    render(<JobKeyFacts {...base} deadline="2027-01-03" listedDeadline="2027-06-09" />);
    expect(screen.getByRole("note")).toHaveTextContent("The ad says applications close 3 Jan; the job board lists 9 Jun. This uses the ad's date.");
  });

  it("adds no note when the dates agree", () => {
    render(<JobKeyFacts {...base} listedDeadline={null} />);
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });
});
