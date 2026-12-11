import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import Applications from "@/pages/Applications";

const supabase = vi.hoisted(() => {
  const applicationRows = [
    {
      id: "application-active",
      user_id: "user-1",
      request_id: "swejobs-user-1-1",
      job_id: 1,
      company: "Active AB",
      job_title: "Backend Engineer",
      job_url: "https://example.com/active",
      status: "applied",
      applied_at: "2026-06-01T12:00:00Z",
      notes: null,
      resume_label: null,
      resume_version_id: null,
      ats_score: null,
      ats_keywords_json: null,
      ats_job_description: null,
      status_history: [],
      source: "swejobs",
      created_at: "2026-06-01T12:00:00Z",
      updated_at: "2026-06-01T12:00:00Z",
    },
    {
      id: "application-rejected",
      user_id: "user-1",
      request_id: null,
      job_id: null,
      company: "Archived AB",
      job_title: "Frontend Engineer",
      job_url: "https://example.com/archived",
      status: "rejected",
      applied_at: "2026-05-01T12:00:00Z",
      notes: null,
      resume_label: null,
      resume_version_id: null,
      ats_score: null,
      ats_keywords_json: null,
      ats_job_description: null,
      status_history: [],
      source: "manual",
      created_at: "2026-05-01T12:00:00Z",
      updated_at: "2026-05-10T12:00:00Z",
    },
  ];
  const createThenableBuilder = (result: { data: unknown; error: null; count?: number }) => {
    const builder: Record<string, unknown> = {};
    const chain = () => proxy;
    const proxy = new Proxy(builder, {
      get(_target, prop: string) {
        if (prop === "then") {
          return (resolve: (value: { data: unknown; error: null; count?: number }) => unknown, reject?: (reason?: unknown) => unknown) =>
            Promise.resolve(result).then(resolve, reject);
        }
        if (prop === "single" || prop === "maybeSingle") {
          return async () => ({ ...result, data: Array.isArray(result.data) ? result.data[0] ?? null : result.data });
        }
        if (
          prop === "select" ||
          prop === "insert" ||
          prop === "update" ||
          prop === "upsert" ||
          prop === "delete" ||
          prop === "eq" ||
          prop === "neq" ||
          prop === "gt" ||
          prop === "gte" ||
          prop === "lt" ||
          prop === "lte" ||
          prop === "in" ||
          prop === "or" ||
          prop === "not" ||
          prop === "is" ||
          prop === "like" ||
          prop === "ilike" ||
          prop === "contains" ||
          prop === "order" ||
          prop === "range" ||
          prop === "limit"
        ) {
          return chain;
        }
        return undefined;
      },
    });
    return proxy;
  };

  return {
    applicationRows,
    from: (table: string) => createThenableBuilder({
      data: table === "applications" ? applicationRows : [],
      error: null,
      count: table === "applications" ? applicationRows.length : 0,
    }),
  };
});

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "user-1" }, loading: false }),
}));

vi.mock("@/components/AppLayout", () => ({
  AppLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase,
}));

function setWideScreen(wide: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: wide && query.includes("min-width"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
    }),
  });
}

function renderPipeline(path = "/applications") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <Applications />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("Pipeline list", () => {
  beforeEach(() => {
    window.localStorage.clear();
    setWideScreen(false);
  });

  it("starts as a list, even on a wide screen, while you have under 30 applications", async () => {
    setWideScreen(true);
    renderPipeline();
    expect(await screen.findByRole("list", { name: "Applications" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps the view you picked", async () => {
    window.localStorage.setItem("swejobs.pipeline.view", "board");
    renderPipeline();
    await screen.findByRole("heading", { name: "Pipeline" });
    expect(screen.getByRole("button", { name: "Board" })).toHaveAttribute("aria-pressed", "true");
  });

  it("groups the list by stage", async () => {
    renderPipeline();
    const list = await screen.findByRole("list", { name: "Applications" });
    expect(within(list).getByRole("heading", { level: 3, name: /^Applied/ })).toBeInTheDocument();
  });

  it("counts each stage group from what the search leaves", async () => {
    supabase.applicationRows.push({ ...supabase.applicationRows[0], id: "application-second", company: "Second AB", job_title: "Data Engineer" });
    try {
      renderPipeline("/applications");
      await screen.findByText("Data Engineer");
      fireEvent.change(screen.getByLabelText("Search applications"), { target: { value: "Data" } });
      const list = await screen.findByRole("list", { name: "Applications" });
      await waitFor(() => expect(within(list).queryByText("Backend Engineer")).not.toBeInTheDocument());
      expect(within(list).getByRole("heading", { level: 3, name: /^Applied/ })).toHaveTextContent(/^Applied\s*1$/);
    } finally {
      supabase.applicationRows.pop();
    }
  });

  it("shows the next step on an application waiting for a reply", async () => {
    renderPipeline();
    const list = await screen.findByRole("list", { name: "Applications" });
    expect(within(list).getByText("Follow up now")).toBeInTheDocument();
  });

  it("holds back the response rate until it means something", async () => {
    renderPipeline();
    await screen.findByRole("heading", { name: "Pipeline" });
    expect(screen.getByText("Response rate appears after your first applications are 2 weeks old.")).toBeInTheDocument();
    expect(screen.queryByText(/^\d+%$/)).not.toBeInTheDocument();
  });
});

describe("Applications page", () => {
  it("renders tracker shell and actions without crashing", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <Applications />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: "Pipeline" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Add application/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Interviewing/ })).toBeInTheDocument();
    expect(screen.getByText("Response rate")).toBeInTheDocument();
    expect(screen.queryByText("Awaiting response")).not.toBeInTheDocument();
    const showArchived = await screen.findByRole("button", { name: "Show archived (1)" });
    expect(screen.queryByText("Archived AB")).not.toBeInTheDocument();

    fireEvent.click(showArchived);
    expect(await screen.findByText("Archived AB")).toBeInTheDocument();
  });

  it("shows closed applications in the Closed stage without toggling archived", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter initialEntries={["/applications?stage=closed"]}>
        <QueryClientProvider client={queryClient}>
          <Applications />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText("Archived AB")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Closed/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText("Rejected and withdrawn roles are hidden.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Show archived/ })).not.toBeInTheDocument();
  });

  it("opens the add dialog when you press n", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <Applications />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    await screen.findByRole("heading", { name: "Pipeline" });
    fireEvent.keyDown(window, { key: "n" });
    expect(await screen.findByText("New application")).toBeInTheDocument();
  });
});
