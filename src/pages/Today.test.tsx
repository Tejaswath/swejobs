import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

const day = 86_400_000;
const iso = (offsetDays: number) => {
  const d = new Date(Date.now() + offsetDays * day);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const ago = (days: number) => new Date(Date.now() - days * day).toISOString();

const baseTables = (): Record<string, unknown[]> => ({
  applications: [
    { id: "a1", status: "applied", company: "Klarna", job_title: "Platform Engineer", applied_at: ago(15), updated_at: ago(15), job_id: 99 },
    { id: "a2", status: "applied", company: "King", job_title: "Game Dev", applied_at: new Date().toISOString(), updated_at: new Date().toISOString(), job_id: 7 },
  ],
  jobs: [
    { id: 1, headline: "Backend Engineer", headline_en: null, lang: "en", employer_name: "Spotify AB", company_canonical: "spotify", application_deadline: iso(2), published_at: new Date().toISOString(), source_url: "https://spotify.com/jobs/1" },
    { id: 7, headline: "Game Dev", headline_en: null, lang: "en", employer_name: "King", company_canonical: "king", application_deadline: iso(1), published_at: new Date().toISOString() },
    { id: 20, headline: "Senior Platform Engineer", headline_en: null, lang: "en", employer_name: "Acme", company_canonical: "acme", application_deadline: iso(3), published_at: new Date().toISOString(), career_stage: "senior" },
    { id: 21, headline: "Graduate Developer", headline_en: null, lang: "en", employer_name: "Volvo", company_canonical: "volvo", application_deadline: null, published_at: new Date(Date.now() - 3_600_000).toISOString(), career_stage: "graduate", years_required_min: 0, source_url: "https://volvo.com/jobs/21" },
  ],
  tracked_jobs: [
    {
      id: 5,
      job_id: 30,
      status: "saved",
      created_at: ago(3),
      updated_at: ago(3),
      jobs: { id: 30, headline: "Data Engineer", headline_en: null, lang: "en", employer_name: "Tink", company_canonical: "tink", municipality: "Stockholm", source_url: "https://tink.com/jobs/30", application_deadline: null },
    },
  ],
  startup_outreach: [
    { id: "o1", status: "drafted", company_name: "Mistral", founder_name: "Ada", gmail_message_id: "r-123", score: 1 },
    { id: "o2", status: "queued", company_name: "Lovable", founder_name: "Bo", gmail_message_id: null, score: 1 },
  ],
});

let tables = baseTables();
let failing: string[] = [];
const writes: Array<{ table: string; row: unknown }> = [];

function chain(table: string) {
  const result = failing.includes(table)
    ? { data: null, error: { message: "network down" }, count: 0 }
    : { data: tables[table] ?? [], error: null, count: (tables[table] ?? []).length };
  const proxy: Record<string, unknown> = {};
  for (const method of ["select", "eq", "gte", "lte", "order", "limit", "in", "not"]) proxy[method] = () => proxy;
  proxy.upsert = async (row: unknown) => {
    writes.push({ table, row });
    return { error: null };
  };
  proxy.maybeSingle = async () => ({ data: null, error: null });
  proxy.then = (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve);
  return proxy;
}

const auth = vi.hoisted(() => ({ user: { id: "user-1", user_metadata: {} as Record<string, unknown> } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => chain(table) } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("@/hooks/useOutreach", () => ({
  useOutreachTouches: () => ({ data: { touches: [], tableMissing: true } }),
  useRecruiters: () => ({ data: [] }),
}));

import Today from "@/pages/Today";

function renderToday(previousVisitIso: string | null = null) {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Today previousVisitIso={previousVisitIso} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  tables = baseTables();
  failing = [];
  writes.length = 0;
  auth.user.user_metadata = {};
  window.sessionStorage.clear();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("Today", () => {
  it("leads with the date and your countdown instead of a greeting", async () => {
    auth.user.user_metadata = { search_deadline: iso(67) };
    renderToday();
    const title = await screen.findByRole("heading", { level: 1 });
    expect(title.textContent).toMatch(/^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day \d{1,2} [A-Z][a-z]{2}$/);
    expect(await screen.findByText(/^67 days to \d{1,2} [A-Z][a-z]{2} · 1 applied this week$/)).toBeInTheDocument();
    expect(screen.queryByText(/^Good (morning|afternoon|evening)$/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Find roles/ })).not.toBeInTheDocument();
  });

  it("puts everything in one queue, most urgent first", async () => {
    renderToday();
    await screen.findByRole("list", { name: "New matches" });
    await screen.findByRole("list", { name: "Write to someone" });
    const titles = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent?.replace(/\d+(?:\/\d+ this week)?$/, ""));
    expect(titles).toEqual(["Write to someone", "Closes this week", "Ready to send", "Decide", "Follow up", "New matches"]);
  });

  it("suggests three employers who hired juniors, each one click from the message", async () => {
    renderToday();
    const list = await screen.findByRole("list", { name: "Write to someone" });
    const links = within(list).getAllByRole("link");
    expect(links).toHaveLength(3);
    expect(links[0]).toHaveAttribute("href", expect.stringMatching(/^\/outreach\/employers\?open=[a-z0-9-]+$/));
  });

  it("shows the deadline, in amber, with one Apply per row, and skips roles you applied to", async () => {
    renderToday();
    const closing = await screen.findByRole("list", { name: "Closes this week" });
    const deadline = within(closing).getByText(/^Closes /);
    expect(deadline.className).toContain("text-warning");
    expect(within(closing).getByRole("link", { name: "Apply to Backend Engineer" })).toHaveAttribute("href", "https://spotify.com/jobs/1");
    expect(within(closing).getAllByRole("listitem")).toHaveLength(1); // King: already applied
  });

  it("lists each role once: a role closing this week isn't repeated under new matches", async () => {
    renderToday();
    const fresh = await screen.findByRole("list", { name: "New matches" });
    expect(within(fresh).queryByText("Backend Engineer")).not.toBeInTheDocument();
    expect(within(fresh).getByRole("link", { name: "Apply to Graduate Developer" })).toHaveAttribute("href", "https://volvo.com/jobs/21");
    expect(within(fresh).getByText("No experience")).toBeInTheDocument();
    expect(screen.queryByText("Senior Platform Engineer")).not.toBeInTheDocument();
  });

  it("asks you to decide on roles saved over a day ago, and opens ready drafts in Gmail", async () => {
    renderToday();
    const decide = await screen.findByRole("list", { name: "Decide" });
    expect(within(decide).getByText("Data Engineer")).toBeInTheDocument();
    expect(within(decide).getByText("Saved 3 days ago")).toBeInTheDocument();
    const ready = screen.getByRole("list", { name: "Ready to send" });
    expect(within(ready).getByRole("link", { name: "Open draft to Mistral" }).getAttribute("href")).toContain("r-123");
    expect(within(ready).queryByText("Lovable")).not.toBeInTheDocument();
  });

  it("follows up two weeks after applying, not before", async () => {
    renderToday();
    const followUp = await screen.findByRole("list", { name: "Follow up" });
    expect(within(followUp).getByText("Platform Engineer")).toBeInTheDocument();
    expect(within(followUp).getByText("No reply in 15 days")).toBeInTheDocument();
    expect(within(followUp).getByRole("link", { name: "Follow up: Platform Engineer" })).toHaveAttribute("href", "/applications?stage=applied");
  });

  it("says when a new role may need Swedish", async () => {
    tables.jobs.push({ id: 22, headline: "Systemutvecklare", headline_en: null, lang: "sv", employer_name: "AFRY", company_canonical: "afry", application_deadline: null, published_at: new Date(Date.now() - 7_200_000).toISOString(), career_stage: "graduate", is_grad_program: true, source_url: "https://afry.com/jobs/22", reason_codes: ["lang:sv"] });
    renderToday();
    const fresh = await screen.findByRole("list", { name: "New matches" });
    const row = within(fresh).getByRole("link", { name: /AFRY/ });
    expect(row).toHaveTextContent("Check: may need Swedish");
  });

  it("says nothing is waiting and points to Explore when the queue is empty", async () => {
    tables = { applications: [], jobs: [], tracked_jobs: [], startup_outreach: [] };
    renderToday();
    expect(await screen.findByText("Nothing waiting.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Browse roles in Explore/ })).toHaveAttribute("href", "/jobs");
  });

  it("doesn't claim nothing is waiting while the lists are still loading", () => {
    renderToday();
    expect(screen.queryByText("Nothing waiting.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Loading")).toBeInTheDocument();
  });

  it("leaves saved roles whose posting is gone out of Decide", async () => {
    (tables.tracked_jobs[0] as { jobs: Record<string, unknown> }).jobs.is_active = false;
    renderToday();
    await screen.findByRole("list", { name: "New matches" });
    expect(screen.queryByRole("list", { name: "Decide" })).not.toBeInTheDocument();
  });

  it("asks if you applied when you come back from a posting, and logs it", async () => {
    renderToday();
    const fresh = await screen.findByRole("list", { name: "New matches" });
    const opened = Date.now();
    fireEvent.click(within(fresh).getByRole("link", { name: "Apply to Graduate Developer" }));
    vi.spyOn(Date, "now").mockReturnValue(opened + 60_000);
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(await screen.findByText(/Did you apply to/)).toHaveTextContent("Graduate Developer");
    fireEvent.click(screen.getByRole("button", { name: /Yes, I applied/ }));
    await waitFor(() => expect(writes.map((write) => write.table)).toEqual(["tracked_jobs", "applications"]));
    expect(writes[0].row).toMatchObject({ user_id: "user-1", job_id: 21, status: "applied" });
  });

  it("says the list failed instead of claiming nothing is waiting", async () => {
    tables = { applications: [], jobs: [], tracked_jobs: [], startup_outreach: [] };
    failing = ["jobs"];
    renderToday();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("Nothing waiting.")).not.toBeInTheDocument();
  });
});
