import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CvList, type CvListItem } from "./CvList";

const CVS: CvListItem[] = [
  { id: "a", label: "Backend", fileName: "backend.pdf", sizeLabel: "120 KB", usedLabel: "Used 3 days ago", isDefault: true, hasFile: true },
  { id: "b", label: "General", fileName: "general.pdf", sizeLabel: "98 KB", usedLabel: "Not used yet", isDefault: false, hasFile: true },
];

function renderList(overrides: Partial<Parameters<typeof CvList>[0]> = {}) {
  const props = {
    items: CVS,
    onOpen: vi.fn(),
    onSetDefault: vi.fn(),
    onRename: vi.fn(),
    onDelete: vi.fn(),
    onUpload: vi.fn(),
    busy: false,
    ...overrides,
  };
  render(<CvList {...props} />);
  return props;
}

describe("CvList", () => {
  it("lists each CV as a row with its default marker and details", () => {
    renderList();
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("Backend")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Default")).toBeInTheDocument();
    expect(within(rows[0]).getByText(/backend\.pdf · 120 KB · Used 3 days ago/)).toBeInTheDocument();
    expect(within(rows[1]).queryByText("Default")).not.toBeInTheDocument();
  });

  it("asks before deleting a CV and deletes only on confirm", () => {
    const props = renderList();
    fireEvent.click(screen.getByRole("button", { name: "Delete General" }));
    expect(props.onDelete).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/can't be undone/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep it" }));
    expect(props.onDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete General" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete CV" }));
    expect(props.onDelete).toHaveBeenCalledWith("b");
  });

  it("offers one upload action when there are no CVs", () => {
    const props = renderList({ items: [] });
    expect(screen.getByText(/No CV yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Upload PDF" }));
    expect(props.onUpload).toHaveBeenCalled();
  });

  it("says CV, never résumé", () => {
    renderList();
    expect(document.body.textContent).not.toMatch(/r[ée]sum[ée]/i);
  });
});
