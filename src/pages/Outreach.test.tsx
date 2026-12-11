import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { FreshRole } from "@/lib/freshRoles";

const NOW = Date.now();
const fresh = (overrides: Partial<FreshRole>): FreshRole => ({
  id: "hn-1",
  source: "hn",
  company: "Acme",
  role: "Founding Engineer",
  batch: "W26",
  location: "Remote (EU)",
  url: "https://acme.dev/jobs",
  email: null,
  postedAt: NOW - 3 * 3_600_000,
  discussUrl: "https://news.ycombinator.com/item?id=1",
  ...overrides,
});

const reachOut = vi.fn();
const actions = {
  queue: { mutate: vi.fn(), isPending: false, variables: undefined },
  reachOut: { mutate: reachOut, isPending: false, variables: undefined },
  skip: { mutate: vi.fn(), isPending: false },
  setStatus: { mutate: vi.fn(), isPending: false },
  updateContact: { mutate: vi.fn(), isPending: false },
  remove: { mutate: vi.fn(), isPending: false },
  addManual: { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false },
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
let gmailAccount: string | null = null;

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "user-1" }, loading: false }) }));
vi.mock("@/hooks/useFreshRoles", () => ({
  useFreshRoles: () => ({
    data: [
      fresh({ id: "hn-old", company: "Lastweek", role: "Backend Engineer", postedAt: NOW - 4 * 86_400_000 }),
      fresh({ id: "hn-new", company: "Acme" }),
      fresh({ id: "wih-sf", company: "Bayco", role: "Engineer", location: "San Francisco", postedAt: NOW - 3_600_000 }),
      fresh({ id: "wih-beta", company: "Beta Labs", role: "Engineer", postedAt: NOW - 60_000 }),
      fresh({ id: "hn-kaida", company: "Kaida", role: "Frontend Engineer", url: "https://kaida.dev/", location: "Tokyo", postedAt: NOW - 120_000 }),
    ],
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("@/hooks/useStartups", () => ({
  useStartupOutreach: () => ({ data: { rows: outreachRows, tableMissing: false }, isLoading: false }),
  useOutreachActions: () => actions,
}));

vi.mock("@/hooks/useOutreachGmail", () => ({
  useOutreachGmail: () => ({
    settings: connected ? { apps_script_url: "https://x/exec", apps_script_secret: "s", daily_draft_cap: 25, track_opens: true } : null,
    settingsLoading: false,
    connected,
    gmailAccount,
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
    gmailAccount = null;
    reachOut.mockReset();
    window.localStorage.clear();
    generate.mockReset();
    connected = true;
  });

  it("sits under Explore as its Startups lens", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Explore" })).toBeInTheDocument();
    const lenses = screen.getByRole("navigation", { name: "Explore lenses" });
    expect(within(lenses).getByRole("link", { name: "Startups" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("navigation", { name: "Outreach views" })).toBeInTheDocument();
  });

  it("lists fresh roles newest first, near you, without companies already in your outreach", () => {
    renderPage();
    const list = screen.getByRole("list", { name: "Fresh roles" });
    expect(within(list).getAllByRole("heading", { level: 3 }).map((node) => node.textContent)).toEqual(["Founding Engineer", "Backend Engineer"]);
    expect(within(list).getByText("New today")).toBeInTheDocument();
    expect(within(list).getByText("This week")).toBeInTheDocument();
    expect(within(list).getByText("Acme · YC W26 · Remote (EU)")).toBeInTheDocument();
  });

  it("shows roles anywhere when Where is set to Anywhere", () => {
    renderPage();
    const where = screen.getByRole("group", { name: "Where" });
    expect(within(where).getByRole("button", { name: "Europe & remote" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(where).getByRole("button", { name: "Anywhere" }));
    expect(within(where).getByRole("button", { name: "Anywhere" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Bayco · YC W26 · San Francisco")).toBeInTheDocument();
  });

  it("links Apply to the posting and queues on Reach out", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "Apply to Acme" })).toHaveAttribute("href", "https://acme.dev/jobs");
    fireEvent.click(screen.getByRole("button", { name: "Reach out to Acme" }));
    expect(reachOut).toHaveBeenCalledWith(expect.objectContaining({ id: "hn-new" }), expect.anything());
  });

  it("remembers skipped roles", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Skip Acme" }));
    expect(screen.queryByRole("button", { name: "Reach out to Acme" })).not.toBeInTheDocument();
    expect(window.localStorage.getItem("swejobs.outreach.fresh-dismissed")).toContain("hn-new");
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

  it("opens the draft in the Gmail account the script runs as", () => {
    gmailAccount = "me@gmail.com";
    renderPage();
    fireEvent.click(screen.getByRole("tab", { name: /Drafted/ }));
    expect(screen.getByRole("link", { name: /Open draft/ })).toHaveAttribute("href", "https://mail.google.com/mail/?authuser=me%40gmail.com#drafts?compose=18c2f");
    gmailAccount = null;
  });

  it("shows approximate opens on sent rows, ignoring your own first look", () => {
    renderPage();
    fireEvent.click(screen.getByRole("tab", { name: /Sent/ }));
    expect(screen.getByLabelText("Opened about 2 times")).toHaveTextContent("2");
  });

  it("shows only the status tabs that have something, and keeps the rest under More", () => {
    renderPage();
    const tabs = screen.getByRole("tablist", { name: "Outreach status" });
    expect(within(tabs).getAllByRole("tab").map((tab) => tab.textContent?.replace(/\d+$/, ""))).toEqual(["Fresh", "Queued", "Drafted", "Sent"]);
    fireEvent.click(screen.getByRole("button", { name: "More statuses" }));
    fireEvent.click(screen.getByRole("button", { name: /Replied/ }));
    expect(within(tabs).getByRole("tab", { name: /Replied/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Nothing here yet")).toBeInTheDocument();
  });

  it("hides Generate drafts until something is ready to draft", () => {
    const saved = outreachRows.splice(0, outreachRows.length);
    renderPage();
    expect(screen.queryByRole("button", { name: /Generate/ })).not.toBeInTheDocument();
    outreachRows.push(...saved);
  });

  it("keeps posted times neutral and the row's actions as quiet text", () => {
    renderPage();
    const list = screen.getByRole("list", { name: "Fresh roles" });
    const time = within(list).getAllByTitle("Posted on Hacker News")[0];
    expect(time.className).toContain("font-mono");
    expect(time.className).not.toContain("text-success");
    expect(screen.getByRole("button", { name: "Reach out to Acme" }).className).not.toMatch(/(^| )border( |$)|border-input/);
  });

  it("keeps what you typed in Add a startup when saving fails, and lets you try again", async () => {
    actions.addManual.mutateAsync.mockRejectedValueOnce(new Error("network down")).mockResolvedValueOnce(undefined);
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Add a startup" }));
    fireEvent.change(screen.getByLabelText("Company"), { target: { value: "Kaida" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to queue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't add Kaida: network down");
    expect(screen.getByLabelText("Company")).toHaveValue("Kaida");
    fireEvent.click(screen.getByRole("button", { name: "Add to queue" }));
    await waitFor(() => expect(screen.queryByLabelText("Company")).not.toBeInTheDocument());
    expect(actions.addManual.mutateAsync).toHaveBeenCalledTimes(2);
  });

  it("says Visit company, not Apply, when the link is only the company's homepage", () => {
    renderPage();
    fireEvent.click(within(screen.getByRole("group", { name: "Where" })).getByRole("button", { name: "Anywhere" }));
    expect(screen.getByRole("link", { name: "Visit Kaida's website" })).toHaveTextContent("Visit company");
    expect(screen.queryByRole("link", { name: "Apply to Kaida" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Apply to Acme" })).toHaveTextContent("Apply");
  });
});
