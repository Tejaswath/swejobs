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

  it("badges postings under a day old as NEW", () => {
    renderCard({ job: { ...baseJob, published_at: new Date(now - 3_600_000).toISOString() } });
    expect(screen.getByText("NEW")).toBeInTheDocument();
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
});
