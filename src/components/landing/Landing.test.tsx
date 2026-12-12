import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const rows = vi.hoisted(() => {
  const iso = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
  return [
    { id: 1, headline: "Senior Platform Engineer", headline_en: null, lang: "en", employer_name: "Big AB", company_canonical: null, municipality: "Stockholm", remote_flag: false, published_at: iso(1), application_deadline: null, career_stage: "senior", years_required_min: 6, is_grad_program: false },
    ...[2, 3, 4, 5, 6, 7].map((id) => ({
      id,
      headline: `Junior Developer ${id}`,
      headline_en: null,
      lang: "en",
      employer_name: `Company ${id}`,
      company_canonical: null,
      municipality: "Göteborg",
      remote_flag: false,
      published_at: iso(id),
      application_deadline: null,
      career_stage: "junior",
      years_required_min: null,
      is_grad_program: false,
    })),
  ];
});

vi.mock("@/hooks/useRoleCounts", () => ({ useRoleCounts: () => ({ data: { eligible: 1234, scanned: 40000 } }) }));
const calls = vi.hoisted(() => [] as Array<[string, ...unknown[]]>);
const failing = vi.hoisted(() => ({ preview: false }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      const query: Record<string, unknown> = {};
      for (const name of ["select", "eq", "not", "neq", "order"])
        query[name] = (...args: unknown[]) => {
          calls.push([name, ...args]);
          return query;
        };
      query.limit = async () => (failing.preview ? { data: null, error: { message: "network down" } } : { data: rows, error: null });
      return query;
    },
  },
}));

import { Landing } from "@/components/landing/Landing";

function renderLanding() {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Landing />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("Landing", () => {
  it("says what SweJobs is in one line, with today's count", () => {
    renderLanding();
    expect(screen.getByRole("heading", { level: 1, name: "Software jobs in Sweden you can actually apply to." })).toBeInTheDocument();
    expect(screen.getByText("1,234 open roles today. None require Swedish, citizenship or clearance; roles that might are marked. Checked every 3 hours.")).toBeInTheDocument();
  });

  it("leads with browsing the roles, and keeps sign-up for the end of the page", () => {
    renderLanding();
    expect(screen.getByRole("link", { name: "Browse 1,234 roles" })).toHaveAttribute("href", "/jobs");
    expect(screen.getByRole("link", { name: "See how it works" })).toHaveAttribute("href", "#how-it-works");
    const signUp = screen.getByRole("link", { name: "Create a free account" });
    expect(signUp).toHaveAttribute("href", "/auth?mode=signup");
    const links = screen.getAllByRole("link").map((node) => node.textContent);
    expect(links.indexOf("Create a free account")).toBeGreaterThan(links.indexOf("Browse 1,234 roles"));
  });

  it("shows five live roles a junior can go for, with company, time and tags", async () => {
    renderLanding();
    await screen.findByText("Junior Developer 2");
    const list = screen.getByRole("list", { name: "Newest roles" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(5);
    expect(within(list).queryByText("Senior Platform Engineer")).not.toBeInTheDocument();
    expect(items[0]).toHaveTextContent("Junior Developer 2");
    expect(items[0]).toHaveTextContent("Company 2");
    expect(items[0]).toHaveTextContent("0–2 yrs");
    expect(items[0]).toHaveTextContent("Göteborg");
    expect(items[0]).toHaveTextContent("2h");
    expect(within(items[0]).getByRole("link")).toHaveAttribute("href", "/jobs?selected=2");
  });

  it("drops the sales furniture: no fake apply prompt, no checkmark row", () => {
    renderLanding();
    expect(screen.queryByText("Did you apply?")).not.toBeInTheDocument();
    expect(screen.queryByText("No spam")).not.toBeInTheDocument();
  });

  it("explains itself with a short founder note, its sources and three steps", () => {
    renderLanding();
    expect(screen.getByRole("heading", { name: "Why this exists" })).toBeInTheDocument();
    const sources = screen.getByRole("list", { name: "Where the roles come from" });
    expect(within(sources).getByText(/JobTech/)).toBeInTheDocument();
    const steps = screen.getByRole("list", { name: "How it works" });
    expect(within(steps).getAllByRole("heading", { level: 3 }).map((node) => node.textContent)).toEqual(["Find", "Apply", "Follow up"]);
  });

  it("lists every feature under its step, linking the ones a visitor can open without an account", () => {
    renderLanding();
    const names = (step: string) =>
      within(screen.getByRole("list", { name: `${step} features` }))
        .getAllByRole("listitem")
        .map((item) => item.firstChild?.textContent);
    expect(names("Find")).toEqual(["Explore", "Graduate roles", "Safeguards", "Facts from the ad", "Startups and consultancies", "Other job boards"]);
    expect(names("Apply")).toEqual(["On the company's site", "By email", "CV fit", "Chrome extension", "AI connector"]);
    expect(names("Follow up")).toEqual(["Today", "Pipeline", "People", "Saved searches", "Export"]);
    const find = within(screen.getByRole("list", { name: "Find features" }));
    expect(find.getByRole("link", { name: "Explore" })).toHaveAttribute("href", "/jobs");
    expect(find.getByRole("link", { name: "Graduate roles" })).toHaveAttribute("href", "/jobs?lens=graduate");
    expect(find.getByRole("link", { name: "Other job boards" })).toHaveAttribute("href", "/portals");
    expect(find.queryByRole("link", { name: "Safeguards" })).not.toBeInTheDocument();
  });

  it("never features a role whose ad has no description to judge it by", async () => {
    renderLanding();
    await screen.findByText("Junior Developer 2");
    expect(calls).toContainEqual(["not", "description", "is", null]);
    expect(calls).toContainEqual(["neq", "description", ""]);
  });

  it("says the newest roles couldn't load, with a way to try again, instead of hiding the list", async () => {
    failing.preview = true;
    renderLanding();
    expect(await screen.findByText("The newest roles couldn't load.")).toBeInTheDocument();
    failing.preview = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Junior Developer 2")).toBeInTheDocument();
  });
});
