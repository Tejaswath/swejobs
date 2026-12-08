import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ApplyPromptBar } from "@/components/jobs/ApplyPromptBar";

const pending = { jobId: 7, title: "Backend Engineer", company: "Spotify", url: null, at: 0 };

describe("ApplyPromptBar", () => {
  it("asks about the job and routes each answer", () => {
    const handlers = { onApplied: vi.fn(), onNotForMe: vi.fn(), onLater: vi.fn(), onDismiss: vi.fn() };
    render(<ApplyPromptBar pending={pending} {...handlers} />);

    expect(screen.getByRole("dialog", { name: "Did you apply?" })).toHaveTextContent(
      "Did you apply to Backend Engineer at Spotify?",
    );
    fireEvent.click(screen.getByRole("button", { name: /Yes, I applied/ }));
    fireEvent.click(screen.getByRole("button", { name: /Not for me/ }));
    fireEvent.click(screen.getByRole("button", { name: /Later/ }));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(handlers.onApplied).toHaveBeenCalledTimes(1);
    expect(handlers.onNotForMe).toHaveBeenCalledTimes(1);
    expect(handlers.onLater).toHaveBeenCalledTimes(1);
    expect(handlers.onDismiss).toHaveBeenCalledTimes(1);
  });

  it("locks the answers while a save is in flight", () => {
    render(<ApplyPromptBar pending={pending} busy onApplied={vi.fn()} onNotForMe={vi.fn()} onLater={vi.fn()} onDismiss={vi.fn()} />);
    expect(screen.getByRole("button", { name: /Yes, I applied/ })).toBeDisabled();
  });
});
