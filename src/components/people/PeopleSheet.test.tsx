import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

const touchesState = { tableMissing: false };

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "user-1" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn() } }));
vi.mock("@/hooks/useOutreach", () => ({
  useRecruiters: () => ({
    data: [
      { id: "r1", name: "Anna Svensson", company: "Spotify AB", email: "anna@spotify.com", title: "Recruiter", linkedin_url: "" },
      { id: "r2", name: "Bo Ek", company: "Klarna", email: null, title: "", linkedin_url: "" },
    ],
  }),
  useOutreachTouches: () => ({ data: { touches: [], tableMissing: touchesState.tableMissing } }),
  useEmailTemplates: () => ({ data: [] }),
}));

import { PeopleSheet } from "@/components/people/PeopleSheet";

function renderSheet(contactId?: string) {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <PeopleSheet
        application={{ id: "a1", company: "Spotify", job_title: "Backend Engineer" }}
        contactId={contactId}
        onOpenChange={vi.fn()}
      />
    </QueryClientProvider>,
  );
}

describe("PeopleSheet", () => {
  it("lists only contacts at the application's company", () => {
    renderSheet();
    expect(screen.getByText("Anna Svensson")).toBeInTheDocument();
    expect(screen.queryByText("Bo Ek")).not.toBeInTheDocument();
  });

  it("drafts a message filled in for the chosen contact", () => {
    renderSheet();
    fireEvent.click(screen.getByText("Anna Svensson"));
    expect(screen.getByLabelText("Subject")).toHaveValue("Backend Engineer at Spotify");
    expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toMatch(/^Hi Anna,/);
    expect(screen.getByRole("link", { name: /Open in mail app/ })).toHaveAttribute(
      "href",
      expect.stringMatching(/^mailto:anna@spotify\.com\?subject=Backend%20Engineer%20at%20Spotify/),
    );
  });

  it("explains and blocks logging until the table exists", () => {
    touchesState.tableMissing = true;
    renderSheet();
    fireEvent.click(screen.getByText("Anna Svensson"));
    expect(screen.getByText(/one-time database update/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Mark as sent/ })).toBeDisabled();
    touchesState.tableMissing = false;
  });

  it("opens straight on the message for the contact passed in", () => {
    renderSheet("r1");
    expect(screen.getByLabelText("Subject")).toHaveValue("Backend Engineer at Spotify");
  });

  it("keeps the add-contact form behind a button when contacts exist", () => {
    renderSheet();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Add someone/ }));
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
  });
});
