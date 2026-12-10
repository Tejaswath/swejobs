import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WhereMenu } from "./WhereMenu";

describe("WhereMenu", () => {
  it("sums up the countries in one button and lists them when opened", async () => {
    const onChange = vi.fn();
    render(<WhereMenu selected={["SE", "DK", "NO", "FI"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Where: Sweden + 3" }));
    expect(await screen.findByRole("button", { name: "Denmark" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Abroad" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "Abroad" }));
    expect(onChange).toHaveBeenCalledWith(["SE", "DK", "NO", "FI", "XX"]);
  });

  it("never leaves you with no country", async () => {
    const onChange = vi.fn();
    render(<WhereMenu selected={["SE"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Where: Sweden" }));
    fireEvent.click(await screen.findByRole("button", { name: "Sweden" }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
