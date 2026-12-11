import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/AppLayout", () => ({ AppLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));

import Privacy from "@/pages/Privacy";

describe("Privacy", () => {
  it("points privacy questions at a place that takes them", () => {
    render(
      <MemoryRouter>
        <Privacy />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", { name: /open an issue on GitHub/i });
    expect(link).toHaveAttribute("href", "https://github.com/Tejaswath/swejobs/issues/new");
    expect(screen.queryByText(/support channel on the SweJobs homepage/)).not.toBeInTheDocument();
  });
});
