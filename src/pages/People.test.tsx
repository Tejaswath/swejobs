import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  recruiters: [] as Array<Record<string, unknown>>,
  recruitersFail: false,
  inserted: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "user-1" }, loading: false }) }));
vi.mock("@/components/AppLayout", () => ({ AppLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/people/PeopleSheet", () => ({ PeopleSheet: () => null }));
vi.mock("@/components/people/ContactSheet", () => ({
  ContactSheet: ({ contact }: { contact: { name: string } | null }) => (contact ? <div role="dialog" aria-label={`Sheet for ${contact.name}`} /> : null),
}));
vi.mock("@/hooks/useOutreach", () => ({
  useRecruiters: () => (state.recruitersFail ? { data: undefined, isLoading: false, isError: true } : { data: state.recruiters, isLoading: false }),
  useOutreachTouches: () => ({ data: { touches: [], tableMissing: false }, isLoading: false }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const query: Record<string, unknown> = {};
      query.select = () => query;
      query.eq = async () => ({ data: [], error: null });
      query.insert = async (row: Record<string, unknown>) => {
        if (table === "recruiters") state.inserted.push(row);
        return { error: null };
      };
      return query;
    },
  },
}));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

import People from "@/pages/People";

const person = (id: number) => ({ id: `r${id}`, name: `Person ${id}`, company: `Firm ${id}`, title: "Recruiter", email: null, linkedin_url: null });

function renderPeople(path = "/people") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <People />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  state.recruiters = [];
  state.inserted = [];
  state.recruitersFail = false;
  toast.mockClear();
});

describe("People", () => {
  it("teaches how to add people when there are none, and takes a pasted profile link", async () => {
    renderPeople();
    expect(screen.getByText("Add people from LinkedIn with the extension, or paste a profile URL.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("LinkedIn profile URL"), { target: { value: "linkedin.com/in/anna-svensson-1a2b3c" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    await waitFor(() => expect(state.inserted).toEqual([{ user_id: "user-1", name: "Anna Svensson", linkedin_url: "https://www.linkedin.com/in/anna-svensson-1a2b3c" }]));
  });

  it("says what's wrong with a link that isn't a profile", () => {
    renderPeople();
    fireEvent.change(screen.getByLabelText("LinkedIn profile URL"), { target: { value: "https://linkedin.com/company/spotify" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Paste a LinkedIn profile link, like linkedin.com/in/name.");
    expect(state.inserted).toHaveLength(0);
  });

  it("skips the filters while there are only a few people, as full-width rows", () => {
    state.recruiters = [person(1), person(2), person(3), person(4)];
    renderPeople();
    expect(screen.queryByRole("tablist", { name: "Filter people" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Search people")).not.toBeInTheDocument();
    expect(screen.getByRole("list", { name: "People" }).className).not.toContain("grid-cols-2");
  });

  it("keeps the paste-a-profile box under the list once you have people", () => {
    state.recruiters = [person(1)];
    renderPeople();
    expect(screen.getByLabelText("LinkedIn profile URL")).toBeInTheDocument();
  });

  it("shows the filters from five people", () => {
    state.recruiters = [1, 2, 3, 4, 5].map(person);
    renderPeople();
    expect(screen.getByRole("tablist", { name: "Filter people" })).toBeInTheDocument();
    expect(screen.getByLabelText("Search people")).toBeInTheDocument();
  });

  it("doesn't add someone who is already in People", async () => {
    state.recruiters = [{ ...person(1), name: "Anna Svensson", linkedin_url: "https://www.linkedin.com/in/anna-svensson-1a2b3c" }];
    renderPeople();
    fireEvent.change(screen.getByLabelText("LinkedIn profile URL"), { target: { value: "https://se.linkedin.com/in/anna-svensson-1a2b3c/" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Anna Svensson is already in People.");
    expect(state.inserted).toHaveLength(0);
  });

  it("says People couldn't load instead of showing an empty list to add to", () => {
    state.recruitersFail = true;
    renderPeople();
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load your people. Reload the page to try again.");
    expect(screen.queryByText("No people yet")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("LinkedIn profile URL")).not.toBeInTheDocument();
  });

  it("opens anyone's sheet from their name, even with no application", () => {
    state.recruiters = [person(1)];
    renderPeople();
    fireEvent.click(screen.getByRole("button", { name: "Person 1" }));
    expect(screen.getByRole("dialog", { name: "Sheet for Person 1" })).toBeInTheDocument();
  });

  it("opens the person a reminder points to", () => {
    state.recruiters = [person(1), person(2)];
    renderPeople("/people?contact=r2");
    expect(screen.getByRole("dialog", { name: "Sheet for Person 2" })).toBeInTheDocument();
  });
});
