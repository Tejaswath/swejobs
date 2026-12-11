import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CommandDialog, CommandInput, CommandList } from "@/components/ui/command";

describe("CommandDialog", () => {
  it("is a named dialog, so screen readers announce it and Radix logs no error", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <CommandDialog open>
        <CommandInput placeholder="Go to…" />
        <CommandList />
      </CommandDialog>,
    );
    expect(screen.getByRole("dialog", { name: "Go to a page" })).toBeInTheDocument();
    expect(error.mock.calls.flat().join(" ")).not.toMatch(/DialogTitle/);
    error.mockRestore();
  });
});
