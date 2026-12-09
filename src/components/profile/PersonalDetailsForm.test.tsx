import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/profile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/profile")>();
  return {
    ...actual,
    getUserProfile: vi.fn(async () => ({
      user_id: "u1",
      first_name: "Alex",
      last_name: "Berg",
      email: "alex@example.com",
      phone: "",
      headline: "Junior developer",
      location: "Stockholm",
      linkedin_url: "",
      portfolio_url: "",
      github_url: "",
      about_me: "",
    })),
    upsertUserProfile: vi.fn(async () => undefined),
  };
});

import { PersonalDetailsForm } from "./PersonalDetailsForm";

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PersonalDetailsForm userId="u1" />
    </QueryClientProvider>,
  );
}

describe("PersonalDetailsForm", () => {
  it("groups fields into settings sections", async () => {
    renderForm();
    expect(await screen.findByDisplayValue("Alex")).toBeInTheDocument();
    for (const name of ["You", "Contact", "Links", "About"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
  });

  it("enables Save only when something changed, and says so", async () => {
    renderForm();
    const first = await screen.findByDisplayValue("Alex");
    const save = screen.getByRole("button", { name: "Save profile" });
    expect(save).toBeDisabled();
    expect(screen.getByText("Saved as Alex Berg")).toBeInTheDocument();

    fireEvent.change(first, { target: { value: "Alexa" } });
    expect(save).toBeEnabled();
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
  });
});
