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

  it("leads with the search across every company board, as part of the header", () => {
    auth.user = null;
    renderPage();
    const search = screen.getByRole("navigation", { name: "Search every company jobs board" });
    expect(within(search).getByRole("link", { name: /Sweden/ })).toHaveAttribute("target", "_blank");
    expect(search.closest("section")).toBeNull();
    expect(search.className).not.toMatch(/(^| )border( |$)/);
  });

  it("makes each board's whole row the link, with the arrow beside its description", () => {
    auth.user = null;
    renderPage();
    const row = screen.getAllByRole("link", { name: /The Hub/ })[0];
    const note = within(row).getByText("Nordic startups");
    expect(note.parentElement?.querySelector("svg")).not.toBeNull();
  });
});
