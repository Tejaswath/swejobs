import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.fn();
let settings: { apps_script_url: string; apps_script_secret: string } | null = null;
const createDrafts = vi.fn();
const ping = vi.fn();

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/useOutreachGmail", () => ({ useOutreachSettings: () => ({ data: settings }) }));
vi.mock("@/lib/profile", () => ({
  getUserProfile: async () => ({ full_name: "Tejaswath Barla", headline: "", linkedin_url: "https://linkedin.com/in/tejas" }),
}));
vi.mock("@/lib/resumes", () => ({
  fetchDefaultResume: async () => ({ file_name: "Tejaswath_Barla_Resume.pdf", label: "CV", storage_path: "u/cv.pdf" }),
  defaultResumeAttachment: async () => ({ fileName: "Tejaswath_Barla_Resume.pdf", attachment: { name: "Tejaswath_Barla_Resume.pdf", mimeType: "application/pdf", base64: "JVBE" } }),
}));
vi.mock("@/lib/appsScript", async () => {
  const actual = await vi.importActual<typeof import("@/lib/appsScript")>("@/lib/appsScript");
  return { ...actual, createAppsScriptClient: () => ({ ping, createDrafts }) };
});

import { ApplyButton } from "@/components/jobs/ApplyKit";

const SPAZA = {
  id: 31808164,
  headline: "Junior mjukvaruutvecklare till SPAZA",
  title: "Junior software developer at SPAZA",
  company: "Runius Design AB",
  source_name: "jobtech",
  source_url: "https://arbetsformedlingen.se/platsbanken/annonser/31808164",
};

function renderButton(props: Partial<Parameters<typeof ApplyButton>[0]> = {}) {
  const onMarkApplied = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <ApplyButton job={SPAZA} userId="user-1" applied={false} onMarkApplied={onMarkApplied} {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { onMarkApplied };
}

function adWithEmail() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => ({ application_details: { email: "application@spaza.se", url: null, reference: null } }) })),
  );
}

beforeEach(() => {
  settings = null;
  toast.mockReset();
  createDrafts.mockReset();
  ping.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("ApplyButton", () => {
  it("links to the posting when the ad has no email address", () => {
    vi.stubGlobal("fetch", vi.fn());
    const onOpenPosting = vi.fn();
    renderButton({ job: { ...SPAZA, source_name: "greenhouse", source_url: "https://boards.greenhouse.io/acme/jobs/1" }, onOpenPosting });
    const link = screen.getByRole("link", { name: /Apply/ });
    expect(link).toHaveAttribute("href", "https://boards.greenhouse.io/acme/jobs/1");
    fireEvent.click(link);
    expect(onOpenPosting).toHaveBeenCalled();
  });

  it("offers Apply by email with the address, and quotes the ad's own title and number", async () => {
    adWithEmail();
    renderButton();
    fireEvent.click(await screen.findByRole("button", { name: /Apply by email/ }));
    expect(await screen.findByLabelText("To")).toHaveValue("application@spaza.se");
    await waitFor(() =>
      expect(screen.getByLabelText("Subject")).toHaveValue("Application: Junior mjukvaruutvecklare till SPAZA (Platsbanken ad 31808164) – Tejaswath Barla"),
    );
    expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toContain("the Junior mjukvaruutvecklare till SPAZA role");
    expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toContain("My CV is attached.");
  });

  it("creates a Gmail draft with the CV, then lets you mark it applied", async () => {
    adWithEmail();
    settings = { apps_script_url: "https://script.google.com/x", apps_script_secret: "s" };
    ping.mockResolvedValue({ ok: true, email: "tejas@gmail.com", version: "2026-12-14" });
    createDrafts.mockResolvedValue([{ key: "apply-31808164", draftId: "d1", messageId: "m1", attached: 1 }]);
    const { onMarkApplied } = renderButton();
    fireEvent.click(await screen.findByRole("button", { name: /Apply by email/ }));
    await screen.findByText(/Attach my CV \(Tejaswath_Barla_Resume\.pdf\)/);
    fireEvent.click(screen.getByRole("button", { name: /Create Gmail draft/ }));
    expect(await screen.findByText(/The draft is in Gmail with your CV attached/)).toBeInTheDocument();
    const [drafts] = createDrafts.mock.calls[0];
    expect(drafts[0].to).toBe("application@spaza.se");
    expect(drafts[0].attachments).toEqual([{ name: "Tejaswath_Barla_Resume.pdf", mimeType: "application/pdf", base64: "JVBE" }]);
    expect(drafts[0].text).toContain("Tejaswath Barla");
    expect(screen.getByRole("link", { name: /Open draft/ })).toHaveAttribute("href", "https://mail.google.com/mail/?authuser=tejas%40gmail.com#drafts?compose=m1");
    fireEvent.click(screen.getByRole("button", { name: /I sent it/ }));
    expect(onMarkApplied).toHaveBeenCalled();
  });

  it("warns before drafting when the Gmail script is too old to attach the CV", async () => {
    adWithEmail();
    settings = { apps_script_url: "https://script.google.com/x", apps_script_secret: "s" };
    ping.mockResolvedValue({ ok: true, email: "tejas@gmail.com", version: null });
    renderButton();
    fireEvent.click(await screen.findByRole("button", { name: /Apply by email/ }));
    expect(await screen.findByText(/Your Gmail script is older than SweJobs/)).toBeInTheDocument();
  });

  it("opens Gmail's compose window when Gmail isn't connected", async () => {
    adWithEmail();
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    renderButton();
    fireEvent.click(await screen.findByRole("button", { name: /Apply by email/ }));
    await waitFor(() => expect((screen.getByLabelText("Subject") as HTMLInputElement).value).toContain("Tejaswath Barla"));
    fireEvent.click(screen.getByRole("button", { name: /Open in Gmail/ }));
    await waitFor(() => expect(open).toHaveBeenCalled());
    const url = new URL(String(open.mock.calls[0][0]).replace("#", ""));
    expect(url.searchParams.get("to")).toBe("application@spaza.se");
    expect(createDrafts).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it("asks you to log it after opening Gmail's compose window", async () => {
    adWithEmail();
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const { onMarkApplied } = renderButton();
    fireEvent.click(await screen.findByRole("button", { name: /Apply by email/ }));
    await waitFor(() => expect((screen.getByLabelText("Subject") as HTMLInputElement).value).toContain("Tejaswath Barla"));
    fireEvent.click(screen.getByRole("button", { name: /Open in Gmail/ }));
    fireEvent.click(await screen.findByRole("button", { name: /I sent it/ }));
    expect(onMarkApplied).toHaveBeenCalled();
    open.mockRestore();
  });

  it("signed out, sends you to the ad instead of a draft you can't make", async () => {
    adWithEmail();
    renderButton({ userId: undefined });
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole("button", { name: /Apply by email/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Apply/ })).toHaveAttribute("href", SPAZA.source_url);
  });

  it("copies a one-line prompt for the AI assistant", async () => {
    adWithEmail();
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    renderButton();
    fireEvent.click(await screen.findByRole("button", { name: /Apply by email/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Write it with AI/ }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("Prepare my application for SweJobs job 31808164: Junior software developer at SPAZA at Runius Design AB."),
    );
  });

  it("shows the prompt to copy by hand when the browser blocks copying", async () => {
    adWithEmail();
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async () => Promise.reject(new Error("denied")) } });
    Object.defineProperty(document, "execCommand", { configurable: true, value: () => false });
    renderButton();
    fireEvent.click(await screen.findByRole("button", { name: /Apply by email/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Write it with AI/ }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Copy this into your AI assistant",
          description: "Prepare my application for SweJobs job 31808164: Junior software developer at SPAZA at Runius Design AB.",
        }),
      ),
    );
  });
});
