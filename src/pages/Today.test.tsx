import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const day = 86_400_000;
const iso = (offsetDays: number) => {
  const d = new Date(Date.now() + offsetDays * day);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const tables: Record<string, unknown[]> = {
  applications: [
    { id: "a1", status: "applied", company: "Klarna", job_title: "Platform Engineer", applied_at: new Date(Date.now() - 9 * day).toISOString(), updated_at: new Date(Date.now() - 9 * day).toISOString(), job_id: 99 },
    { id: "a2", status: "applied", company: "King", job_title: "Game Dev", applied_at: new Date().toISOString(), updated_at: new Date().toISOString(), job_id: 7 },
  ],
  jobs: [
    { id: 1, headline: "Backend Engineer", headline_en: null, lang: "en", employer_name: "Spotify AB", company_canonical: "spotify", application_deadline: iso(2), published_at: new Date().toISOString(), source_url: "https://spotify.com/jobs/1" },
    { id: 7, headline: "Game Dev", headline_en: null, lang: "en", employer_name: "King", company_canonical: "king", application_deadline: iso(1), published_at: new Date().toISOString() },
    { id: 20, headline: "Senior Platform Engineer", headline_en: null, lang: "en", employer_name: "Acme", company_canonical: "acme", application_deadline: iso(3), published_at: new Date().toISOString(), career_stage: "senior" },
    { id: 21, headline: "Graduate Developer", headline_en: null, lang: "en", employer_name: "Volvo", company_canonical: "volvo", application_deadline: null, published_at: new Date(Date.now() - 3_600_000).toISOString(), career_stage: "graduate", years_required_min: 0, source_url: "https://volvo.com/jobs/21" },
  ],
};

function chain(table: string) {
  const result = { data: tables[table] ?? [], error: null };
  const proxy: Record<string, unknown> = {};
  for (const method of ["select", "eq", "gte", "lte", "order", "limit"]) proxy[method] = () => proxy;
  proxy.then = (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve);
  return proxy;
}

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => chain(table) } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "user-1" } }) }));
vi.mock("@/hooks/useOutreach", () => ({
  useOutreachTouches: () => ({ data: { touches: [], tableMissing: true } }),
  useRecruiters: () => ({ data: [] }),
}));

import Today from "@/pages/Today";

describe("Today", () => {
  it("shows what needs doing: closing roles you haven't applied to, follow-ups, stats", async () => {
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <Today previousVisitIso={null} />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(await screen.findAllByText("Backend Engineer")).not.toHaveLength(0);
    // Compact deadline in rows; 2 days or fewer is the only red.
    const closingList = screen.getByRole("list", { name: "Closing this week" });
    const closingIn2 = within(closingList).getByText(/^Closes (?!today|tomorrow)/);
    expect(closingIn2.className).toContain("text-danger");
    expect(screen.queryByText(/Closes tomorrow/)).not.toBeInTheDocument(); // King role already applied to
    expect(screen.getByText("Platform Engineer")).toBeInTheDocument();
    expect(screen.getByText("No reply in 9 days")).toBeInTheDocument();
    expect(screen.getByLabelText("Quick stats")).toHaveTextContent("1Applied today");
  });

  it("leads with fresh roles you can apply to in one click", async () => {
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <Today previousVisitIso={null} />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: /Fresh roles/ })).toBeInTheDocument();
    const fresh = await screen.findByRole("list", { name: "Fresh roles" });
    expect(within(fresh).getByRole("link", { name: "Apply to Backend Engineer" })).toHaveAttribute("href", "https://spotify.com/jobs/1");
  });

  it("highlights top picks above the lists, with the reason they're worth it", async () => {
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <Today previousVisitIso={null} />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    const picks = await screen.findByRole("list", { name: "Top picks" });
    expect(within(picks).getByText("Backend Engineer")).toBeInTheDocument();
    expect(within(picks).getByText("Target company")).toBeInTheDocument();
    // Senior roles and roles you already applied to never make the cut.
    expect(within(picks).queryByText("Senior Platform Engineer")).not.toBeInTheDocument();
    expect(within(picks).queryByText("Game Dev")).not.toBeInTheDocument();
  });

  it("hides senior roles and lists top picks (Spotify is a target company) before no-experience roles", async () => {
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <Today previousVisitIso={null} />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    const fresh = await screen.findByRole("list", { name: "Fresh roles" });
    const titles = Array.from(fresh.querySelectorAll("a[aria-label^='Apply to']")).map((link) => link.getAttribute("aria-label"));
    expect(titles).toEqual(["Apply to Backend Engineer", "Apply to Graduate Developer"]);
    expect(screen.queryByText("Senior Platform Engineer")).not.toBeInTheDocument();
    expect(screen.getByText("No experience")).toBeInTheDocument();
  });

  it("says when a fresh role may need Swedish, and never makes it a top pick", async () => {
    const swedishAd = { id: 22, headline: "Systemutvecklare", headline_en: null, lang: "sv", employer_name: "AFRY", company_canonical: "afry", application_deadline: null, published_at: new Date(Date.now() - 7_200_000).toISOString(), career_stage: "graduate", is_grad_program: true, source_url: "https://afry.com/jobs/22", reason_codes: ["lang:sv"] };
    tables.jobs.push(swedishAd);
    try {
      render(
        <MemoryRouter>
          <QueryClientProvider client={new QueryClient()}>
            <Today previousVisitIso={null} />
          </QueryClientProvider>
        </MemoryRouter>,
      );
      const fresh = await screen.findByRole("list", { name: "Fresh roles" });
      const row = within(fresh).getByRole("link", { name: /AFRY/ });
      expect(row).toHaveTextContent("Check: may need Swedish");
      const picks = screen.queryByRole("list", { name: "Top picks" });
      if (picks) expect(within(picks).queryByText("Systemutvecklare")).not.toBeInTheDocument();
    } finally {
      tables.jobs.pop();
    }
  });

  it("doesn't claim there's nothing new while roles are still loading", () => {
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <Today previousVisitIso={null} />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    // First render, before any query resolves.
    expect(screen.queryByText(/Nothing new in the last 3 days/)).not.toBeInTheDocument();
    expect(screen.getAllByLabelText("Loading").length).toBeGreaterThan(0);
  });
});
