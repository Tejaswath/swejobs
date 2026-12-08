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
  {
    id: "r2",
    user_id: "user-1",
    startup_id: "3",
    company_name: "Gamma",
    company_website: "",
    founder_name: "Lin Wu",
    founder_title: "CTO",
    linkedin_url: null,
    email: "lin@gamma.dev",
    email_confidence: "high",
    score: 6,
    status: "drafted",
    gmail_message_id: "18c2f",
    open_events: [],
  },
  {
    id: "r3",
    user_id: "user-1",
    startup_id: "4",
    company_name: "Delta",
    company_website: "",
    founder_name: "Kim Park",
    founder_title: "CEO",
    linkedin_url: null,
    email: "kim@delta.dev",
    email_confidence: "high",
    score: 5,
    status: "queued",
    drafted_at: null,
    open_events: [],
  },
  {
    id: "r4",
    user_id: "user-1",
    startup_id: "5",
    company_name: "Epsilon",
    company_website: "",
    founder_name: "Noor Ali",
    founder_title: "CEO",
    linkedin_url: null,
    email: "noor@epsilon.dev",
    email_confidence: "high",
    score: 4,
    status: "sent",
    sent_at: "2026-12-01T09:00:00.000Z",
    open_events: ["2026-12-01T09:00:30.000Z", "2026-12-01T10:00:00.000Z", "2026-12-02T08:00:00.000Z"],
  },
];

const generate = vi.fn();
const sync = vi.fn();
let connected = true;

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

vi.mock("@/hooks/useOutreachGmail", () => ({
  useOutreachGmail: () => ({
    settings: connected ? { apps_script_url: "https://x/exec", apps_script_secret: "s", daily_draft_cap: 25, track_opens: true } : null,
    settingsLoading: false,
    connected,
    saveSettings: { mutateAsync: vi.fn() },
    generate: { mutate: generate, isPending: false },
    sync: { mutate: sync, isPending: false },
    syncIsDue: () => false,
  }),
}));
vi.mock("@/lib/profile", () => ({ getUserProfile: async () => null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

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
  beforeEach(() => {
    queue.mockReset();
    generate.mockReset();
    connected = true;
  });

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
    expect(tab).toHaveTextContent("2");
    fireEvent.click(tab);
    expect(screen.getByText("Ada Byron")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Edit email for Ada Byron/ })).toBeInTheDocument();
  });

  it("generates up to 20 drafts when Gmail is connected", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /Generate 1 draft/ }));
    expect(generate).toHaveBeenCalledWith(20);
  });

  it("offers Connect Gmail when the script is not set up", () => {
    connected = false;
    renderPage();
    expect(screen.getByRole("button", { name: /Connect Gmail/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Generate/ })).not.toBeInTheDocument();
  });

  it("links drafted rows to the Gmail draft", () => {
    renderPage();
    fireEvent.click(screen.getByRole("tab", { name: /Drafted/ }));
    expect(screen.getByRole("link", { name: /Open draft/ })).toHaveAttribute("href", "https://mail.google.com/mail/u/0/#drafts?compose=18c2f");
  });

  it("shows approximate opens on sent rows, ignoring your own first look", () => {
    renderPage();
    fireEvent.click(screen.getByRole("tab", { name: /Sent/ }));
    expect(screen.getByLabelText("Opened about 2 times")).toHaveTextContent("2");
  });
});
