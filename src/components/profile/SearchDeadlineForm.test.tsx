import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SearchDeadlineForm } from "@/components/profile/SearchDeadlineForm";

const state = vi.hoisted(() => ({ deadline: null as string | null, mutate: vi.fn(), isPending: false }));

vi.mock("@/hooks/useSearchDeadline", () => ({
  useSearchDeadline: () => ({ deadline: state.deadline, save: { mutate: state.mutate, isPending: state.isPending } }),
}));

describe("SearchDeadlineForm", () => {
  beforeEach(() => {
    state.deadline = null;
    state.mutate.mockReset();
  });

  it("saves a date you pick", () => {
    render(<SearchDeadlineForm />);
    const input = screen.getByLabelText("Search deadline");
    fireEvent.change(input, { target: { value: "2027-02-15" } });
    fireEvent.click(screen.getByRole("button", { name: "Save deadline" }));
    expect(state.mutate).toHaveBeenCalledWith("2027-02-15", expect.anything());
  });

  it("shows the saved date and lets you clear it", () => {
    state.deadline = "2027-02-15";
    render(<SearchDeadlineForm />);
    expect(screen.getByLabelText("Search deadline")).toHaveValue("2027-02-15");
    expect(screen.getByRole("button", { name: "Save deadline" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(state.mutate).toHaveBeenCalledWith(null, expect.anything());
  });
});
