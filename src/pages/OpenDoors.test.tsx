import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const inserts: Array<{ table: string; row: Record<string, unknown> }> = [];
const copyText = vi.hoisted(() => vi.fn(async () => true));

function chain(table: string) {
  const data: Record<string, unknown> = {
    resume_versions: { parsed_text: "Python, SQL" },
    applications: [],
  };
  const proxy: Record<string, unknown> = {};
  for (const method of ["select", "eq", "order"]) proxy[method] = () => proxy;
  proxy.maybeSingle = async () => ({ data: data[table] ?? null, error: null });
  proxy.single = async () => ({ data: { id: "person-1" }, error: null });
  proxy.insert = (row: Record<string, unknown>) => {
    inserts.push({ table, row });
    return proxy;
  };
  proxy.then = (resolve: (value: unknown) => unknown) => Promise.resolve({ data: data[table] ?? [], error: null }).then(resolve);
  return proxy;
}

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => chain(table) } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "user-1" }, loading: false }) }));
vi.mock("@/components/AppLayout", () => ({ AppLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/hooks/useOutreach", () => ({ useRecruiters: () => ({ data: [] }), useOutreachTouches: () => ({ data: { touches: [] } }) }));
vi.mock("@/lib/clipboard", () => ({ copyText }));
vi.mock("@/lib/profile", () => ({ getUserProfile: async () => ({ full_name: "Sam Lee", headline: "", portfolio_url: "https://sam.dev" }) }));
vi.mock("@/data/openDoors.json", () => ({
  default: {
    from: "2026-01-02", to: "2027-01-01", adsRead: 30000, earlyAds: 2,
    employers: [
      { name: "Acme AB", roles: 2, last: "2026-08-01", titles: ["Junior Data Scientist"], cities: ["Stockholm"], skills: ["python"], agency: false },
      { name: "Beta AB", roles: 1, last: "2026-08-01", titles: ["Junior Java Developer"], cities: ["Lund"], skills: ["java"], agency: false },
    ],
  },
}));

import OpenDoors from "@/pages/OpenDoors";

const show = (path = "/outreach/employers") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <OpenDoors />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("OpenDoors", () => {
  beforeEach(() => {
    inserts.length = 0;
    copyText.mockClear();
  });

  it("lists employers with what they advertised and what's on the CV", async () => {
    show();
    const acme = await screen.findByRole("listitem", { name: "Acme" });
    expect(within(acme).getByText(/2 junior roles, last in August · Stockholm/)).toBeInTheDocument();
    expect(within(acme).getByText("On your CV: python")).toBeInTheDocument();
    expect(screen.getByText("0 of 5 messages this week")).toBeInTheDocument();
  });

  it("opens the employer Today linked to, copies the message and saves the person with a follow-up", async () => {
    show("/outreach/employers?open=acme-ab");
    const acme = await screen.findByRole("listitem", { name: "Acme" });
    fireEvent.change(within(acme).getByLabelText("Name of the person at Acme"), { target: { value: "Anna Berg" } });
    fireEvent.click(within(acme).getByRole("button", { name: "Copy message" }));
    await waitFor(() => expect(copyText).toHaveBeenCalledWith(expect.stringContaining("Hi Anna,")));
    fireEvent.click(within(acme).getByRole("button", { name: "I wrote to them" }));
    await waitFor(() => expect(inserts.map((insert) => insert.table)).toEqual(["recruiters", "outreach_touches"]));
    expect(inserts[0].row).toMatchObject({ name: "Anna Berg", company: "Acme" });
    expect(inserts[1].row).toMatchObject({ recruiter_id: "person-1", channel: "linkedin", follow_up_on: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
  });
});
