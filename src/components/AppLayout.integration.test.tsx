import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppLayout } from "@/components/AppLayout";
import { ExploreRedirect } from "@/components/shell/ExploreRedirect";

const auth = vi.hoisted(() => ({
  user: { id: "user-1", email: "user@example.com", app_metadata: {} as Record<string, unknown> },
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: auth.user, signOut: vi.fn() }),
}));

function renderLayout() {
  render(
    <MemoryRouter initialEntries={["/jobs"]}>
      <AppLayout>
        <div>Page content</div>
      </AppLayout>
    </MemoryRouter>,
  );
}

describe("AppLayout navigation", () => {
  beforeEach(() => {
    auth.user.app_metadata = {};
  });

  it("keeps the core loop primary and authenticated utilities under More", async () => {
    renderLayout();

    expect(screen.getAllByRole("link", { name: "Pipeline" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Saved Jobs" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "People" }).length).toBeGreaterThan(0);
    expect(screen.queryByText("Skill Gap")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    expect(await screen.findByRole("link", { name: "Outreach" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Privacy" })).toBeInTheDocument();
  });

  it("hides Admin from accounts without the admin role", async () => {
    renderLayout();
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    await screen.findByRole("link", { name: "Privacy" });
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
  });

  it("shows Admin to an account whose app metadata says admin", async () => {
    auth.user.app_metadata = { role: "admin" };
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
