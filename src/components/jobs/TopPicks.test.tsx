import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TopPicks } from "@/components/jobs/TopPicks";

const job = {
  id: 7,
  headline: "Graduate Software Engineer",
  employer_name: "Spotify",
  company_canonical: "spotify",
  is_grad_program: true,
  source_url: "https://spotify.com/jobs/7",
  published_at: new Date().toISOString(),
};

describe("TopPicks", () => {
  it("lets you mark a pick applied or not relevant without opening it", () => {
    const onHide = vi.fn();
    const onMarkApplied = vi.fn();
    render(
      <TopPicks
        jobs={[job]}
        renderOpen={(_job, children, className) => <a href="#role" className={className}>{children}</a>}
        onHide={onHide}
        onMarkApplied={onMarkApplied}
      />,
    );
    const card = within(screen.getByRole("list", { name: "Top picks" })).getByRole("listitem");

    fireEvent.click(within(card).getByRole("button", { name: "I applied to Graduate Software Engineer" }));
    expect(onMarkApplied).toHaveBeenCalledWith(job);

    fireEvent.click(within(card).getByRole("button", { name: "Not relevant: Graduate Software Engineer" }));
    expect(onHide).toHaveBeenCalledWith(job);
  });

  it("shows only Apply when no quick actions are wired", () => {
    render(<TopPicks jobs={[job]} renderOpen={(_job, children, className) => <a href="#role" className={className}>{children}</a>} />);
    expect(screen.queryByRole("button", { name: /Not relevant/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Apply to Graduate Software Engineer" })).toBeInTheDocument();
  });
});
