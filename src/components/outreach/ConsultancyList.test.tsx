import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import type { ConsultancyRow } from "@/lib/consultancyRanking";

import { ConsultancyList } from "./ConsultancyList";

const NOW = new Date("2026-12-09T12:00:00Z");

const job = (id: number, headline: string, over: Record<string, unknown> = {}) => ({
  job: {
    id,
    headline,
    headline_en: null,
    lang: "en",
    company_canonical: "hiq",
    employer_name: "HiQ",
    published_at: "2026-12-08T09:00:00Z",
    application_deadline: null,
    source_url: `https://example.com/${id}`,
    municipality: "Göteborg",
    career_stage: "junior",
    career_stage_confidence: 0.9,
    years_required_min: null,
    is_grad_program: false,
    swedish_required: false,
    citizenship_required: false,
    security_clearance_required: false,
    ...over,
  },
  restricted: false,
  tier: 1 as const,
  closingSoon: false,
});

const ROWS: ConsultancyRow[] = [
  {
    entry: {
      key: "hiq",
      name: "HiQ",
      canonicals: ["hiq"],
      careersUrl: "https://career.hiq.se",
      openApplicationUrl: "https://career.hiq.se/connect",
      programme: { name: "HiQ Leap", url: "https://career.hiq.se/pages/leap", note: "Opens in January" },
      verifiedAt: "2026-12-09",
    },
    jobs: [job(1, "Junior .NET developer"), { ...job(2, "Utvecklare", { swedish_required: true }), restricted: true }],
    best: job(1, "Junior .NET developer"),
    openCount: 1,
    contacted: false,
  },
  {
    entry: {
      key: "alten",
      name: "ALTEN",
      canonicals: ["alten"],
      careersUrl: "https://www.alten.se/en/career",
      contactEmail: "recruitment@alten.se",
      verifiedAt: "2026-12-09",
    },
    jobs: [],
    best: null,
    openCount: 0,
    contacted: true,
  },
];

function renderList(over: Partial<Parameters<typeof ConsultancyList>[0]> = {}) {
  const props = { rows: ROWS, gmailReady: true, draftingKey: null, onCopyIntro: vi.fn(), onDraft: vi.fn(), now: NOW, ...over };
  render(
    <MemoryRouter>
      <ConsultancyList {...props} />
    </MemoryRouter>,
  );
  return props;
}

describe("ConsultancyList", () => {
  it("shows each firm with its best role, count and ways in", () => {
    renderList();
    const hiq = screen.getByRole("listitem", { name: "HiQ" });
    expect(within(hiq).getByText("1 open to you")).toBeInTheDocument();
    expect(within(hiq).getByRole("link", { name: /Junior \.NET developer/ })).toHaveAttribute("href", "/jobs?selected=1");
    expect(within(hiq).getByRole("link", { name: "Open application" })).toHaveAttribute("href", "https://career.hiq.se/connect");
    expect(within(hiq).getByRole("link", { name: /HiQ Leap/ })).toHaveAttribute("href", "https://career.hiq.se/pages/leap");
    expect(within(hiq).getByRole("link", { name: "Careers site" })).toHaveAttribute("target", "_blank");
  });

  it("keeps firms with no junior roles, says so, and marks ones you contacted", () => {
    renderList();
    const alten = screen.getByRole("listitem", { name: "ALTEN" });
    expect(within(alten).getByText(/No junior roles listed right now/)).toBeInTheDocument();
    expect(within(alten).getByText("Contacted")).toBeInTheDocument();
  });

  it("reveals the rest of a firm's roles on request, restricted ones labelled", () => {
    renderList();
    const hiq = screen.getByRole("listitem", { name: "HiQ" });
    expect(within(hiq).queryByText("Utvecklare")).not.toBeInTheDocument();
    fireEvent.click(within(hiq).getByRole("button", { name: "1 more role" }));
    expect(within(hiq).getByText("Utvecklare")).toBeInTheDocument();
    expect(within(hiq).getByText("Swedish required")).toBeInTheDocument();
  });

  it("offers a Gmail draft only where the firm publishes an address and Gmail is connected", () => {
    const props = renderList();
    const hiq = screen.getByRole("listitem", { name: "HiQ" });
    expect(within(hiq).queryByRole("button", { name: "Gmail draft" })).not.toBeInTheDocument();
    fireEvent.click(within(hiq).getByRole("button", { name: "Copy intro" }));
    expect(props.onCopyIntro).toHaveBeenCalledWith(ROWS[0]);

    fireEvent.click(within(screen.getByRole("listitem", { name: "ALTEN" })).getByRole("button", { name: "Gmail draft" }));
    expect(props.onDraft).toHaveBeenCalledWith(ROWS[1]);
  });

  it("never says Send", () => {
    renderList();
    expect(document.body.textContent).not.toMatch(/\bsend\b/i);
  });
});
