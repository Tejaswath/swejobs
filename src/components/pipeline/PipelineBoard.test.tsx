import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { PipelineBoard } from "@/components/pipeline/PipelineBoard";
import type { TrackedJobWithJob } from "@/hooks/useTrackedJobs";
import type { ApplicationRow } from "@/lib/applications";

const app = (id: string, status: string, company: string, job_title: string): ApplicationRow =>
  ({
    id,
    status,
    company,
    job_title,
    applied_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-01T10:00:00Z",
    created_at: "2026-12-01T10:00:00Z",
    job_url: "https://example.com",
    notes: null,
  }) as unknown as ApplicationRow;

const saved = [
  { id: 5, job_id: 50, status: "saved", created_at: "2026-12-02T10:00:00Z", jobs: { id: 50, headline: "Data Engineer", employer_name: "Tink", municipality: null, source_url: null } },
] as unknown as TrackedJobWithJob[];

function renderBoard() {
  const props = {
    applications: [app("a1", "applied", "Klarna", "Payments Engineer"), app("a2", "oa", "Ericsson", "RAN Developer")],
    saved,
    onMove: vi.fn(),
    onOpen: vi.fn(),
    onPeople: vi.fn(),
    onMarkSavedApplied: vi.fn(),
  };
  render(
    <MemoryRouter>
      <PipelineBoard {...props} />
    </MemoryRouter>,
  );
  return props;
}

describe("PipelineBoard", () => {
  it("shows one column per stage with its cards", () => {
    renderBoard();
    expect(screen.getByRole("listitem", { name: "Saved, 1" })).toHaveTextContent("Data Engineer");
    expect(screen.getByRole("listitem", { name: "Applied, 1" })).toHaveTextContent("Payments Engineer");
    expect(screen.getByRole("listitem", { name: "Interviewing, 1" })).toHaveTextContent("Assessment");
    expect(screen.getByRole("listitem", { name: "Offer, 0" })).toBeInTheDocument();
  });

  it("puts the next step on cards still waiting for a reply", () => {
    renderBoard();
    expect(screen.getByRole("listitem", { name: "Applied, 1" })).toHaveTextContent(/Follow up (now|\d{1,2} [A-Z][a-z]{2})/);
    expect(screen.getByRole("listitem", { name: "Interviewing, 1" })).not.toHaveTextContent(/Follow up/);
  });

  it("moves a card when it is dropped on another column", () => {
    const props = renderBoard();
    const card = screen.getByText("Payments Engineer").closest("article")!;
    const store: Record<string, string> = {};
    const dataTransfer = { setData: (k: string, v: string) => (store[k] = v), getData: (k: string) => store[k], effectAllowed: "" };
    fireEvent.dragStart(card, { dataTransfer });
    const offer = screen.getByRole("listitem", { name: "Offer, 0" });
    fireEvent.dragOver(offer, { dataTransfer });
    fireEvent.drop(offer, { dataTransfer });
    expect(props.onMove).toHaveBeenCalledWith(expect.objectContaining({ id: "a1" }), "offer");
  });

  it("ignores a drop back into the same column", () => {
    const props = renderBoard();
    const card = screen.getByText("RAN Developer").closest("article")!;
    const store: Record<string, string> = {};
    const dataTransfer = { setData: (k: string, v: string) => (store[k] = v), getData: (k: string) => store[k], effectAllowed: "" };
    fireEvent.dragStart(card, { dataTransfer });
    fireEvent.drop(screen.getByRole("listitem", { name: "Interviewing, 1" }), { dataTransfer });
    expect(props.onMove).not.toHaveBeenCalled();
  });

  it("marks a saved role as applied", () => {
    const props = renderBoard();
    fireEvent.click(screen.getByRole("button", { name: /Mark applied/ }));
    expect(props.onMarkSavedApplied).toHaveBeenCalledWith(saved[0]);
  });
});
