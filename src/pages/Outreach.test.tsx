import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Startup } from "@/lib/startups";

const startup = (overrides: Partial<Startup>): Startup => ({
  id: "1",
  slug: "acme",
  name: "Acme",
  website: "https://acme.dev",
  domain: "acme.dev",
  one_liner: "Developer tools for APIs",
  batch: "Winter 2026",
  batch_date: "2026-01-01",
  team_size: 2,
  locations: "Remote",
  regions: ["Remote"],
  tags: ["Developer Tools", "B2B"],
  industry: "B2B",
  is_hiring: true,
  logo_url: null,
  founders: null,
  jobs: null,
  ...overrides,
});

const queue = vi.fn();
const actions = {
  queue: { mutate: queue, isPending: false, variables: undefined },
  skip: { mutate: vi.fn(), isPending: false },
  setStatus: { mutate: vi.fn(), isPending: false },
  updateContact: { mutate: vi.fn(), isPending: false },
  remove: { mutate: vi.fn(), isPending: false },
  addManual: { mutate: vi.fn(), isPending: false },
};

const outreachRows = [
  {
    id: "r1",
    user_id: "user-1",
    startup_id: "2",
    company_name: "Beta Labs",
    company_website: "https://beta.dev",
    founder_name: "Ada Byron",
    founder_title: "CEO",
    linkedin_url: null,
    email: "",
    email_confidence: "low",
    score: 7,
    status: "queued",
    open_events: [],
  },
];

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "user-1" }, loading: false }) }));
vi.mock("@/hooks/useStartups", () => ({
  useStartups: () => ({
    data: {
      startups: [
        startup({ id: "old", name: "Oldco", batch: "Winter 2012", batch_date: "2012-01-01", team_size: 400, regions: ["United States of America"], locations: "SF", tags: [], one_liner: "Shops" }),
        startup({ id: "1", name: "Acme" }),
        startup({ id: "2", name: "Beta Labs" }),
      ],
      tableMissing: false,
    },
    isLoading: false,
  }),
  useUserSkills: () => ({ data: [] }),
  useStartupOutreach: () => ({ data: { rows: outreachRows, tableMissing: false }, isLoading: false }),
  useOutreachActions: () => actions,
}));

import Outreach from "@/pages/Outreach";

function renderPage() {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <Outreach />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("Outreach", () => {
  beforeEach(() => queue.mockReset());

  it("lists hiring startups best fit first and hides ones already in your outreach", () => {
    renderPage();
    const list = screen.getByRole("list", { name: "Startups" });
    const names = within(list).getAllByRole("heading", { level: 3 }).map((node) => node.textContent);
    expect(names).toEqual(["Acme", "Oldco"]);
    expect(within(list).getAllByLabelText(/Fit score/)[0]).toHaveTextContent(/\d+/);
  });

  it("queues a startup with its score", () => {
    renderPage();
    fireEvent.click(screen.getAllByRole("button", { name: /Queue Acme/ })[0]);
    expect(queue).toHaveBeenCalledWith(expect.objectContaining({ startup: expect.objectContaining({ id: "1" }), score: expect.any(Number) }));
  });

  it("shows queued founders with a count and asks for an email when confidence is low", () => {
    renderPage();
    const tab = screen.getByRole("tab", { name: /Queued/ });
    expect(tab).toHaveTextContent("1");
    fireEvent.click(tab);
    expect(screen.getByText("Ada Byron")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Edit email for Ada Byron/ })).toBeInTheDocument();
  });
});
