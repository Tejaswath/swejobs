import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { resetTranslatorCache } from "@/lib/browserTranslate";
import { TranslatableDescription } from "./TranslatableDescription";

function installFakeTranslator() {
  const translate = vi.fn(async (text: string) => (text === "Vi söker en utvecklare" ? "We are looking for a developer" : text));
  (globalThis as Record<string, unknown>).Translator = {
    availability: vi.fn(async () => "available"),
    create: vi.fn(async () => ({ translate })),
  };
}

afterEach(() => {
  localStorage.clear();
  delete (globalThis as Record<string, unknown>).Translator;
  resetTranslatorCache();
});

describe("TranslatableDescription", () => {
  it("switches a Swedish ad between Svenska and English", async () => {
    installFakeTranslator();
    render(<TranslatableDescription description="Vi söker en utvecklare" descriptionEn={null} lang="sv" />);
    expect(await screen.findByRole("button", { name: "Svenska" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(await screen.findByText("We are looking for a developer")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Svenska" }));
    expect(screen.getByText("Vi söker en utvecklare")).toBeInTheDocument();
  });

  it("remembers the reading language", () => {
    const { unmount } = render(<TranslatableDescription description="Vi söker" descriptionEn="We are looking" lang="sv" />);
    fireEvent.click(screen.getByRole("button", { name: "Svenska" }));
    unmount();
    render(<TranslatableDescription description="Vi söker" descriptionEn="We are looking" lang="sv" />);
    expect(screen.getByText("Vi söker")).toBeInTheDocument();
    expect(screen.queryByText("We are looking")).not.toBeInTheDocument();
  });

  it("offers no translation for English ads", async () => {
    installFakeTranslator();
    render(<TranslatableDescription description="We build things" descriptionEn={null} lang="en" />);
    expect(await screen.findByText("We build things")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "English" })).not.toBeInTheDocument();
  });

  it("points to Chrome's page translation when the built-in translator is missing", async () => {
    render(<TranslatableDescription description="Vi söker en utvecklare" descriptionEn={null} lang="sv" />);
    expect(await screen.findByText(/right-click.*Translate to English/i)).toBeInTheDocument();
  });

  it("uses a stored translation when there is one", () => {
    render(<TranslatableDescription description="Vi söker" descriptionEn="We are looking" lang="sv" />);
    expect(screen.getByText("We are looking")).toBeInTheDocument();
  });
});
