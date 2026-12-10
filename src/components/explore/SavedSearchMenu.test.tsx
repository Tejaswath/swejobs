import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  inserted: [] as Array<Record<string, unknown>>,
  failInsert: false,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      const query: Record<string, unknown> = {};
      query.select = () => query;
      query.eq = () => query;
      query.order = async () => ({ data: db.rows, error: null });
      query.insert = async (row: Record<string, unknown>) => {
        if (db.failInsert) return { error: { message: "nope" } };
        db.inserted.push(row);
        db.rows = [{ id: 99, ...row }, ...db.rows];
        return { error: null };
      };
      return query;
    },
  },
}));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

import { SavedSearchMenu } from "./SavedSearchMenu";

const plain = { search: "", remoteOnly: false, lang: "all", lens: "broad", includeJobtech: false };

function renderMenu(view = plain) {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SavedSearchMenu userId="user-1" view={view} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  db.rows = [];
  db.inserted = [];
  db.failInsert = false;
  toast.mockClear();
});

describe("SavedSearchMenu", () => {
  it("lists your saved searches as links back into Explore", async () => {
    db.rows = [{ id: 1, name: "React, remote", keywords: ["react"], remote_only: true, english_only: false, lens: "broad", include_jobtech_in_high_signal: false }];
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Saved searches" }));
    expect(await screen.findByRole("link", { name: "React, remote" })).toHaveAttribute("href", "/jobs?search=react&remote=1");
    expect(screen.getByRole("link", { name: "Manage saved searches" })).toHaveAttribute("href", "/searches");
  });

  it("says when there are none, and that the plain view has nothing to save", async () => {
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Saved searches" }));
    expect(await screen.findByText("No saved searches yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Save this search/ })).toBeDisabled();
    expect(screen.getByText("Type a search or set a filter first.")).toBeInTheDocument();
  });

  it("saves what's on screen in one click", async () => {
    renderMenu({ ...plain, search: "react", remoteOnly: true });
    fireEvent.click(screen.getByRole("button", { name: "Saved searches" }));
    fireEvent.click(await screen.findByRole("button", { name: "Save this search" }));
    await waitFor(() => expect(db.inserted).toHaveLength(1));
    expect(db.inserted[0]).toEqual({
      user_id: "user-1",
      name: "react · remote",
      keywords: ["react"],
      remote_only: true,
      english_only: false,
      lens: "broad",
      include_jobtech_in_high_signal: false,
    });
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Search saved" }));
    expect(await screen.findByRole("button", { name: "This search is saved" })).toBeDisabled();
  });

  it("doesn't save the same search twice", async () => {
    db.rows = [{ id: 1, name: "react", keywords: ["react"], remote_only: false, english_only: false, lens: "broad", include_jobtech_in_high_signal: false }];
    renderMenu({ ...plain, search: "react" });
    fireEvent.click(screen.getByRole("button", { name: "Saved searches" }));
    expect(await screen.findByRole("button", { name: "This search is saved" })).toBeDisabled();
  });

  it("says so when saving fails", async () => {
    db.failInsert = true;
    renderMenu({ ...plain, search: "react" });
    fireEvent.click(screen.getByRole("button", { name: "Saved searches" }));
    fireEvent.click(await screen.findByRole("button", { name: "Save this search" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Couldn't save this search", variant: "destructive" })));
  });
});
