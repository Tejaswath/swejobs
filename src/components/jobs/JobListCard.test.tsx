import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { JobListCard } from "@/components/jobs/JobListCard";

const now = Date.now();
const baseJob = {
  id: 1,
  headline: "Backend Engineer",
  headline_en: null,
  lang: "en",
  municipality: "Stockholm",
  remote_flag: false,
  company_tier: "A",
  application_deadline: null,
  published_at: new Date(now - 2 * 86_400_000).toISOString(),
};

function renderCard(overrides: Partial<Parameters<typeof JobListCard>[0]> = {}) {
  const props = {
    job: baseJob,
    displayEmployer: "Spotify",
    careerLabel: "junior",
    isSelected: false,
    isSeen: false,
    isApplied: false,
    trackedStatus: undefined,
    watched: false,
    fit: null,
    onOpen: vi.fn(),
    onHide: vi.fn(),
    ...overrides,
  };
  render(<JobListCard {...props} />);
  return props;
}

describe("JobListCard", () => {
  it("shows the role, employer, location and posting age", () => {
    renderCard();
    expect(screen.getByRole("heading", { name: "Backend Engineer" })).toBeInTheDocument();
    expect(screen.getByText("Spotify")).toBeInTheDocument();
    expect(screen.getByText("Stockholm")).toBeInTheDocument();
    expect(screen.getByText("2d")).toBeInTheDocument();
  });

  it("tags roles the pipeline isn't sure you can apply to", () => {
    renderCard({ job: { ...baseJob, reason_codes: ["lang:sv", "check:clearance"] } });
    expect(screen.getByText("Check: may need Swedish")).toHaveAttribute("title", expect.stringMatching(/written in Swedish/));
    expect(screen.getByText("Check: may need clearance")).toBeInTheDocument();
  });

  it("shows no check tag on a clean role", () => {
    renderCard({ job: { ...baseJob, reason_codes: ["language_matched"] } });
    expect(screen.queryByText(/^Check:/)).not.toBeInTheDocument();
  });

  it("marks postings under a day old with a quiet new dot", () => {
    renderCard({ job: { ...baseJob, published_at: new Date(now - 3_600_000).toISOString() } });
    expect(screen.getByLabelText("New today")).toBeInTheDocument();
    expect(screen.queryByText("NEW")).not.toBeInTheDocument();
  });

  it("opens on click and Enter, hides without opening", () => {
    const props = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Open details for Backend Engineer" }));
    fireEvent.keyDown(screen.getByRole("button", { name: "Open details for Backend Engineer" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Hide Backend Engineer" }));
    expect(props.onOpen).toHaveBeenCalledTimes(2);
    expect(props.onHide).toHaveBeenCalledTimes(1);
  });

  it("dims roles you've already seen", () => {
    renderCard({ isSeen: true });
    expect(screen.getByRole("heading", { name: "Backend Engineer" }).className).toContain("text-muted-foreground");
  });

  it("does not dim a seen role while it is selected", () => {
    renderCard({ isSeen: true, isSelected: true });
    expect(screen.getByRole("heading", { name: "Backend Engineer" }).className).not.toContain("text-muted-foreground");
  });

  it("marks applied roles", () => {
    renderCard({ isApplied: true });
    expect(screen.getByLabelText("Applied")).toBeInTheDocument();
  });

  it("offers a one-click Apply to the company's posting without opening the details", () => {
    const onApply = vi.fn();
    const props = renderCard({ applyUrl: "https://jobs.example.com/1", onApply });
    const link = screen.getByRole("link", { name: "Apply to Backend Engineer" });
    expect(link).toHaveAttribute("href", "https://jobs.example.com/1");
    expect(link).toHaveAttribute("target", "_blank");
    fireEvent.click(link);
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(props.onOpen).not.toHaveBeenCalled();
  });

  it("hides Apply once you've applied or when there is no posting link", () => {
    renderCard({ applyUrl: null });
    expect(screen.queryByRole("link", { name: /Apply to/ })).not.toBeInTheDocument();
  });

  it("keeps ages calm: muted text, not colour", () => {
    renderCard();
    expect(screen.getByText("2d").className).toContain("text-muted-foreground");
    expect(screen.getByText("2d").className).not.toContain("text-success");
  });

  it("keeps the row Apply quiet: no filled button in a repeated row", () => {
    renderCard({ applyUrl: "https://jobs.example.com/1" });
    expect(screen.getByRole("link", { name: "Apply to Backend Engineer" }).className).not.toContain("bg-primary");
  });
});
