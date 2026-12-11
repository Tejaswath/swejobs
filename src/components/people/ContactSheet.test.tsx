import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ updates: [] as Array<{ table: string; values: unknown; id: unknown }>, inserts: [] as Array<{ table: string; row: unknown }> }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "user-1" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      update: (values: unknown) => ({
        eq: async (_column: string, id: unknown) => {
          db.updates.push({ table, values, id });
          return { error: null };
        },
      }),
      insert: async (row: unknown) => {
        db.inserts.push({ table, row });
        return { error: null };
      },
    }),
  },
}));

import { ContactSheet } from "@/components/people/ContactSheet";

const anna = { id: "r1", name: "Anna Svensson", title: null, company: null, email: null, linkedin_url: "https://www.linkedin.com/in/anna" };

function renderSheet(last: { id: string; sent_at: string; follow_up_on: string | null; replied_at: string | null } | null = null) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ContactSheet contact={anna as never} lastTouch={last as never} onOpenChange={() => {}} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  db.updates.length = 0;
  db.inserts.length = 0;
});

describe("ContactSheet", () => {
  it("lets you fill in who someone is, before any application exists", async () => {
    renderSheet();
    fireEvent.change(screen.getByLabelText("Company"), { target: { value: "Spotify" } });
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Recruiter" } });
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    await waitFor(() => expect(db.updates[0]).toMatchObject({ table: "recruiters", id: "r1", values: { company: "Spotify", title: "Recruiter" } }));
  });

  it("refuses an email address that isn't one", () => {
    renderSheet();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "mistyped-email" } });
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(screen.getByRole("alert")).toHaveTextContent("That email address doesn't look right.");
    expect(db.updates).toHaveLength(0);
  });

  it("logs a message you sent yourself, with the follow-up date you pick", async () => {
    renderSheet();
    fireEvent.change(screen.getByLabelText("Follow up on"), { target: { value: "2026-12-18" } });
    fireEvent.click(screen.getByRole("button", { name: "I sent a message" }));
    await waitFor(() =>
      expect(db.inserts[0]).toMatchObject({ table: "outreach_touches", row: { user_id: "user-1", recruiter_id: "r1", application_id: null, follow_up_on: "2026-12-18" } }),
    );
  });

  it("marks a reply, which ends the reminder", async () => {
    renderSheet({ id: "t1", sent_at: "2026-12-01T09:00:00Z", follow_up_on: "2026-12-08", replied_at: null });
    fireEvent.click(screen.getByRole("button", { name: "They replied" }));
    await waitFor(() => expect(db.updates[0]).toMatchObject({ table: "outreach_touches", id: "t1" }));
  });
});
