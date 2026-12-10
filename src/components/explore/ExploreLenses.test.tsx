import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { ExploreLenses } from "./ExploreLenses";

const renderLenses = (props: Parameters<typeof ExploreLenses>[0]) =>
  render(
    <MemoryRouter>
      <ExploreLenses {...props} />
    </MemoryRouter>,
  );

describe("ExploreLenses", () => {
  it("puts startups and other boards next to the role lenses", () => {
    renderLenses({ current: "startups", signedIn: true });
    const nav = screen.getByRole("navigation", { name: "Explore lenses" });
    expect(nav).toHaveTextContent(/^For youGraduateStartupsElsewhere$/);
    expect(screen.getByRole("link", { name: "For you" })).toHaveAttribute("href", "/jobs");
    expect(screen.getByRole("link", { name: "Graduate" })).toHaveAttribute("href", "/jobs?lens=graduate");
    expect(screen.getByRole("link", { name: "Startups" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Elsewhere" })).toHaveAttribute("href", "/portals");
  });

  it("switches role lenses in place on Explore, keeping the search", () => {
    const onJobLens = vi.fn();
    renderLenses({ current: "for_you", signedIn: true, onJobLens });
    expect(screen.getByRole("button", { name: "For you" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "Graduate" }));
    expect(onJobLens).toHaveBeenCalledWith("graduate_trainee");
    expect(screen.getByRole("link", { name: "Startups" })).toHaveAttribute("href", "/outreach");
  });

  it("leaves Startups out when signed out: outreach needs an account", () => {
    renderLenses({ current: "elsewhere", signedIn: false });
    expect(screen.queryByRole("link", { name: "Startups" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Elsewhere" })).toHaveAttribute("aria-current", "page");
  });
});
