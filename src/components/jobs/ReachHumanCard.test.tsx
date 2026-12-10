import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn() } }));
vi.mock("@/hooks/useOutreachGmail", () => ({ useOutreachSettings: () => ({ data: null }) }));
vi.mock("@/lib/profile", () => ({ getUserProfile: async () => ({ full_name: "Tejas Barla", headline: "Junior engineer" }) }));

import { ReachHumanCard } from "@/components/jobs/ReachHumanCard";

function renderCard(props: Partial<Parameters<typeof ReachHumanCard>[0]> = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ReachHumanCard
          jobId={31797800}
          sourceName="jobtech"
          description="Frågor besvaras av hr@acme.se."
          company="Acme AB"
          role="Junior Developer"
          userId="user-1"
          {...props}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("ReachHumanCard", () => {
  it("shows the recruiter listed in a JobTech ad, fetched live from JobTech", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ application_contacts: [{ name: "Anna Svensson", description: "Rekryterare", email: "anna@acme.se" }] }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    renderCard();
    expect(await screen.findByText("Anna Svensson")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("https://jobsearch.api.jobtechdev.se/ad/31797800", expect.anything());
    expect(screen.getByText("hr@acme.se")).toBeInTheDocument();
    // Messages greet the listed recruiter until you type someone else.
    expect(screen.getByText(/^Hi Anna, I'm applying.*put a face/)).toBeInTheDocument();
  });

  it("quotes the Platsbanken ad in the email subject", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => ({ application_contacts: [{ name: "Anna Svensson", email: "anna@acme.se" }] }) })),
    );
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: /^Email$/ }));
    await vi.waitFor(() => expect(open).toHaveBeenCalled());
    const url = new URL(String(open.mock.calls[0][0]).replace("#", ""));
    expect(url.searchParams.get("su")).toBe("Application: Junior Developer (Platsbanken ad 31797800) – Tejas Barla");
    open.mockRestore();
  });

  it("doesn't call JobTech for jobs from other sources", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderCard({ sourceName: "greenhouse", description: "" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("opens LinkedIn searches for the company and personalises the note with the name typed", () => {
    vi.stubGlobal("fetch", vi.fn());
    renderCard({ sourceName: null });
    expect(screen.getByRole("link", { name: /Recruiters/ })).toHaveAttribute("href", expect.stringContaining("keywords=Acme%20recruiter"));
    fireEvent.change(screen.getByLabelText("Their name"), { target: { value: "Bo Ek" } });
    expect(screen.getByText(/^Hi Bo, I'm applying for the Junior Developer role at Acme.*put a face/)).toBeInTheDocument();
  });

  it("asks to reach a person after Apply is clicked", () => {
    vi.stubGlobal("fetch", vi.fn());
    renderCard({ sourceName: null, nudge: true });
    expect(screen.getByText(/Applied\? Put your CV in front of a person now/)).toBeInTheDocument();
  });
});
