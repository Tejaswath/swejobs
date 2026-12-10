import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TopPicks } from "@/components/jobs/TopPicks";
import { buildTaste } from "@/lib/taste";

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

  it("on a phone shows one pick and a See more button instead of a sideways scroll", () => {
    const three = [job, { ...job, id: 8, headline: "Graduate Data Engineer" }, { ...job, id: 9, headline: "Graduate ML Engineer" }];
    render(<TopPicks jobs={three} renderOpen={(_job, children, className) => <a href="#role" className={className}>{children}</a>} />);
    const items = within(screen.getByRole("list", { name: "Top picks" })).getAllByRole("listitem");
    expect(items[0]).not.toHaveClass("hidden");
    expect(items[1]).toHaveClass("hidden", "sm:flex");
    expect(screen.getByRole("list", { name: "Top picks" })).not.toHaveClass("overflow-x-auto");

    fireEvent.click(screen.getByRole("button", { name: "See 2 more" }));
    expect(items[1]).not.toHaveClass("hidden");
    expect(screen.queryByRole("button", { name: "See 2 more" })).not.toBeInTheDocument();
  });

  it("shows no See more button for a single pick", () => {
    render(<TopPicks jobs={[job]} renderOpen={(_job, children, className) => <a href="#role" className={className}>{children}</a>} />);
    expect(screen.queryByRole("button", { name: /^See \d+ more$/ })).not.toBeInTheDocument();
  });

  it("shows only Apply when no quick actions are wired", () => {
    render(<TopPicks jobs={[job]} renderOpen={(_job, children, className) => <a href="#role" className={className}>{children}</a>} />);
    expect(screen.queryByRole("button", { name: /Not relevant/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Apply to Graduate Software Engineer" })).toBeInTheDocument();
  });

  it("likes a pick for more like it, and shows why it's a pick", () => {
    const onToggleLike = vi.fn();
    const solutions = { id: 9, headline: "Solutions Engineer Associate", employer_name: "Acme Labs", source_url: "https://acme.dev/jobs/9", career_stage: "junior" };
    const { rerender } = render(
      <TopPicks
        jobs={[solutions]}
        taste={buildTaste([])}
        likedIds={new Set()}
        onToggleLike={onToggleLike}
        renderOpen={(_job, children, className) => <a href="#role" className={className}>{children}</a>}
      />,
    );
    expect(screen.getByText("Your kind of role")).toBeInTheDocument();
    const like = screen.getByRole("button", { name: "More like this: Solutions Engineer Associate" });
    expect(like).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(like);
    expect(onToggleLike).toHaveBeenCalledWith(solutions);

    rerender(
      <TopPicks
        jobs={[solutions]}
        taste={buildTaste([])}
        likedIds={new Set([9])}
        onToggleLike={onToggleLike}
        renderOpen={(_job, children, className) => <a href="#role" className={className}>{children}</a>}
      />,
    );
    expect(screen.getByRole("button", { name: /^Liked: Solutions Engineer Associate/ })).toHaveAttribute("aria-pressed", "true");
  });
});
