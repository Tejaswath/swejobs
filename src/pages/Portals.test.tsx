import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: null as null | { id: string; email: string; app_metadata: Record<string, unknown> } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: auth.user, signOut: vi.fn() }) }));

import Portals from "@/pages/Portals";

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/portals"]}>
      <Portals />
    </MemoryRouter>,
  );

describe("Portals", () => {
  it("is Explore's Elsewhere lens", () => {
    auth.user = { id: "u1", email: "me@example.com", app_metadata: {} };
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Explore" })).toBeInTheDocument();
    const lenses = screen.getByRole("navigation", { name: "Explore lenses" });
    expect(within(lenses).getByRole("link", { name: "Elsewhere" })).toHaveAttribute("aria-current", "page");
    expect(within(lenses).getByRole("link", { name: "Startups" })).toHaveAttribute("href", "/outreach");
  });

  it("works signed out, without the Startups lens", () => {
    auth.user = null;
    renderPage();
    const lenses = screen.getByRole("navigation", { name: "Explore lenses" });
    expect(within(lenses).queryByRole("link", { name: "Startups" })).not.toBeInTheDocument();
  });
});
