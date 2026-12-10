import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppLayout } from "@/components/AppLayout";
import { ExploreRedirect } from "@/components/shell/ExploreRedirect";

const SIGNED_IN = { id: "user-1", email: "user@example.com", app_metadata: {} as Record<string, unknown> };
const auth = vi.hoisted(() => ({
  user: null as null | { id: string; email: string; app_metadata: Record<string, unknown> },
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: auth.user, signOut: vi.fn() }),
}));

function renderLayout(path = "/jobs") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppLayout>
        <div>Page content</div>
      </AppLayout>
    </MemoryRouter>,
  );
}

describe("AppLayout navigation", () => {
  beforeEach(() => {
    auth.user = { ...SIGNED_IN, app_metadata: {} };
  });

  it("has four tabs: Today, Explore, Pipeline, People", () => {
    renderLayout();
    const main = screen.getByRole("navigation", { name: "Main" });
    expect(within(main).getAllByRole("link").map((link) => link.textContent)).toEqual(["Today", "Explore", "Pipeline", "People"]);
    expect(screen.queryByRole("link", { name: "Saved Jobs" })).not.toBeInTheDocument();
    expect(screen.queryByText("Skill Gap")).not.toBeInTheDocument();
  });

  it("keeps Explore lit on its Startups and Elsewhere lenses", () => {
    for (const path of ["/outreach", "/outreach/consultancies", "/portals"]) {
      const { unmount } = render(
        <MemoryRouter initialEntries={[path]}>
          <AppLayout>
            <div>Page content</div>
          </AppLayout>
        </MemoryRouter>,
      );
      const main = screen.getByRole("navigation", { name: "Main" });
      expect(within(main).getByRole("link", { name: "Explore" })).toHaveAttribute("aria-current", "page");
      unmount();
    }
  });

  it("puts only account things under More: Profile & CVs, Export, Privacy", async () => {
    renderLayout();
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    expect(await screen.findByRole("link", { name: "Profile & CVs" })).toHaveAttribute("href", "/resumes");
    expect(screen.getByRole("link", { name: "Export" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Privacy" })).toBeInTheDocument();
    for (const gone of ["Outreach", "Portals", "Saved searches"]) {
      expect(screen.queryByRole("link", { name: gone })).not.toBeInTheDocument();
    }
  });

  it("hides Admin from accounts without the admin role", async () => {
    renderLayout();
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    await screen.findByRole("link", { name: "Privacy" });
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
  });

  it("shows Admin to an account whose app metadata says admin", async () => {
    auth.user = { ...SIGNED_IN, app_metadata: { role: "admin" } };
    renderLayout();
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    expect(await screen.findByRole("link", { name: "Admin" })).toBeInTheDocument();
  });
});

function Where() {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
}

describe("ExploreRedirect", () => {
  it("sends /explore to /jobs and keeps the query", () => {
    render(
      <MemoryRouter initialEntries={["/explore?q=react&lens=graduate"]}>
        <Routes>
          <Route path="/explore" element={<ExploreRedirect />} />
          <Route path="/jobs" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("where")).toHaveTextContent("/jobs?q=react&lens=graduate");
  });
});

describe("AppLayout signed out", () => {
  beforeEach(() => {
    auth.user = null;
  });

  it("offers Sign in as a quiet link, with no Get started button and no command palette", () => {
    renderLayout("/");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/auth");
    expect(screen.queryByRole("link", { name: "Get started" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open command palette" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Search" })).not.toBeInTheDocument();
  });

  it("signs the footer", () => {
    renderLayout("/");
    expect(screen.getByRole("contentinfo")).toHaveTextContent("Built by Tejas while job hunting in Stockholm.");
  });

  it("leaves Ctrl K to the browser", () => {
    renderLayout("/");
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    expect(screen.queryByPlaceholderText("Go to…")).not.toBeInTheDocument();
  });
});
