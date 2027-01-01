import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import Jobs, {
  isGraduateTraineeCandidate,
  normalizeLensParam,
  semanticJobDedupeKey,
} from "@/pages/Jobs";

const supabase = vi.hoisted(() => {
  let resumeRows = [
    {
      id: "resume-1",
      label: "Default resume",
      file_name: "default-resume.pdf",
      parsed_text: "backend services",
      is_default: true,
    },
  ];
  const job = {
    id: 1,
    is_active: true,
    headline: "Backend Engineer",
    headline_en: null,
    description: "Build reliable backend services.",
    description_en: null,
    employer_name: "Example AB",
    company_canonical: "example",
    company_tier: "A",
    municipality: "Stockholm",
    region: "Stockholm",
    lang: "en",
    remote_flag: false,
    published_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    application_deadline: null,
    employment_type: "Permanent",
    working_hours: "Full-time",
    occupation_label: "Software Engineer",
    source_url: "https://example.com/jobs/1",
    relevance_score: 70,
    role_family: "backend",
    role_family_confidence: 0.95,
    career_stage: "junior",
    career_stage_confidence: 0.9,
    is_grad_program: false,
    years_required_min: 1,
    swedish_required: false,
    consultancy_flag: false,
    citizenship_required: false,
    security_clearance_required: false,
    reason_codes: ["role_family_title_signal", "career_stage_junior"],
    source_provider: "greenhouse",
    source_kind: "direct_company_ats",
    source_feed_key: "example_greenhouse",
    is_direct_company_source: true,
    is_target_role: true,
    is_noise: false,
    source_feed_registry: { quality_band: "verified", high_signal_eligible: true, enabled: true },
  };

  let extraJobs: Array<typeof job> = [];
  let jobsFail = false;
  let applications: Array<{ job_id: number; applied_at: string }> = [];
  const createThenableBuilder = (result: { data: unknown; error: null; count?: number }) => {
    const builder: Record<string, unknown> = {};
    // A detail fetch (.eq("id", n).single()) gets that row, not just the first one.
    let idFilter: unknown = undefined;
    let searchFilter: string | undefined;
    let firstRow = 0;
    const chain = () => proxy;
    const proxy = new Proxy(builder, {
      get(_target, prop: string) {
        if (prop === "then") {
          // A search (.or("headline.ilike.%term%,…")) keeps only rows whose headline holds the term.
          const term = /headline\.ilike\.%([^%]*)%/.exec(searchFilter ?? "")?.[1]?.trim().toLowerCase();
          const filtered =
            term && Array.isArray(result.data)
              ? { ...result, data: (result.data as Array<{ headline?: string }>).filter((row) => String(row.headline ?? "").toLowerCase().includes(term)) }
              : result;
          // Like the real server: the asked range, and never more than 1,000 rows at once.
          const sent = Array.isArray(filtered.data) ? { ...filtered, data: filtered.data.slice(firstRow, firstRow + 1000) } : filtered;
          return (resolve: (value: { data: unknown; error: null; count?: number }) => unknown, reject?: (reason?: unknown) => unknown) =>
            Promise.resolve(sent).then(resolve, reject);
        }
        if (prop === "range") {
          return (from: number) => {
            firstRow = from;
            return proxy;
          };
        }
        if (prop === "or") {
          return (filter: string) => {
            searchFilter = filter;
            return proxy;
          };
        }
        if (prop === "single" || prop === "maybeSingle") {
          return async () => {
            if (!Array.isArray(result.data)) return result;
            const rows = result.data as Array<{ id?: unknown }>;
            const row = idFilter === undefined ? rows[0] : rows.find((item) => String(item.id) === String(idFilter));
            return { ...result, data: row ?? null };
          };
        }
        if (prop === "eq") {
          return (column: string, value: unknown) => {
            if (column === "id") idFilter = value;
            return proxy;
          };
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
    from: (table: string) => {
      if (table === "jobs" && jobsFail) return createThenableBuilder({ data: null, error: { message: "network down" } as never, count: 0 });
      if (table === "jobs") return createThenableBuilder({ data: [job, ...extraJobs], error: null, count: 1 + extraJobs.length });
      if (table === "job_tags") {
        return createThenableBuilder({ data: [{ job_id: 1, tag: "backend" }, { job_id: 1, tag: "kubernetes" }], error: null, count: 2 });
      }
      if (table === "resume_versions") {
        return createThenableBuilder({
          data: resumeRows,
          error: null,
          count: resumeRows.length,
        });
      }
      if (table === "applications") return createThenableBuilder({ data: applications, error: null, count: applications.length });
      if (table === "user_skills") {
        return createThenableBuilder({ data: [{ skill: "backend" }], error: null, count: 1 });
      }
      return createThenableBuilder({ data: [], error: null, count: 0 });
    },
    setResumeRows: (rows: typeof resumeRows) => {
      resumeRows = rows;
    },
    setJobPublishedAt: (value: string) => {
      job.published_at = value;
    },
    setApplications: (rows: Array<{ job_id: number; applied_at: string }>) => {
      applications = rows;
    },
    failJobs: () => {
      jobsFail = true;
    },
    setExtraJobs: (rows: Array<Partial<typeof job>>) => {
      jobsFail = false;
      extraJobs = rows.map((row) => ({ ...job, source_feed_registry: { ...job.source_feed_registry }, ...row }));
    },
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

function renderJobs(path = "/jobs") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <Jobs />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function Address() {
  const location = useLocation();
  return <output data-testid="address">{location.search}</output>;
}

function renderJobsWith(client: QueryClient, path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <Jobs />
        <Address />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

describe("Jobs page", () => {
  beforeEach(() => {
    window.localStorage.clear();
    // These tests look at the list and panel; the Top picks row repeats titles above them.
    window.localStorage.setItem("swejobs:picks-hidden", "1");
    setWideScreen(false);
    supabase.setApplications([]);
    supabase.setExtraJobs([]);
    supabase.setJobPublishedAt(new Date(Date.now() - 2 * 86_400_000).toISOString());
    supabase.setResumeRows([
      {
        id: "resume-1",
        label: "Default resume",
        file_name: "default-resume.pdf",
        parsed_text: "backend services",
        is_default: true,
      },
    ]);
  });

  it("normalizes public lens URL aliases", () => {
    expect(normalizeLensParam("graduate")).toBe("graduate_trainee");
    expect(normalizeLensParam("graduate-trainee")).toBe("graduate_trainee");
    expect(normalizeLensParam("high-signal")).toBe("high_signal");
    expect(normalizeLensParam("for-you")).toBe("broad");
    expect(normalizeLensParam("unknown")).toBe("broad");
  });

  it("gives the same company and title one key however the company is written", () => {
    const stockholm = semanticJobDedupeKey({
      headline: "Systemingenjör till Gripens styrsystem",
      employer_name: "Saab AB",
    });
    const linkoping = semanticJobDedupeKey({
      headline: "Systemingenjör till Gripens styrsystem",
      employer_name: "SAAB AB",
    });

    expect(stockholm).toBe(linkoping);
  });

  it("does not treat missing experience metadata as graduate eligible", () => {
    expect(
      isGraduateTraineeCandidate({
        headline: "DevOps Engineer",
        career_stage: "unknown",
        career_stage_confidence: 0,
        years_required_min: null,
        is_grad_program: false,
      }),
    ).toBe(false);

    expect(
      isGraduateTraineeCandidate({
        headline: "Junior Backend Engineer",
        career_stage: "junior",
        career_stage_confidence: 0.85,
        years_required_min: null,
        is_grad_program: false,
      }),
    ).toBe(true);

    expect(
      isGraduateTraineeCandidate({
        headline: "Experienced Computer Vision Engineer",
        career_stage: "unknown",
        career_stage_confidence: 0.2,
        years_required_min: null,
        is_grad_program: false,
      }),
    ).toBe(false);
  });

  it("renders explore shell without crashing", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: "Explore" })).toBeInTheDocument();
    const lenses = screen.getByRole("navigation", { name: "Explore lenses" });
    expect(lenses).toHaveTextContent(/^For youGraduateStartupsElsewhere$/);
    expect(within(lenses).getByRole("button", { name: "For you" })).toHaveAttribute("aria-current", "page");
    expect(within(lenses).getByRole("link", { name: "Startups" })).toHaveAttribute("href", "/outreach");
    expect(screen.queryByRole("button", { name: "High Signal" })).not.toBeInTheDocument();
  });

  it("keeps High Signal links working though it left the lens bar", async () => {
    render(
      <MemoryRouter initialEntries={["/jobs?lens=high_signal"]}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("button", { name: "Open details for Backend Engineer" })).toBeInTheDocument();
    const lenses = screen.getByRole("navigation", { name: "Explore lenses" });
    expect(within(lenses).getByRole("button", { name: "For you" })).not.toHaveAttribute("aria-current");
  });

  it("filters by place from one Where menu, with topics apart from My companies", async () => {
    renderJobs();
    expect(await screen.findByRole("button", { name: "Where: Sweden + 3" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Countries" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "My companies" })).toHaveAttribute("aria-pressed", "false");
    const topics = screen.getByRole("group", { name: "Topics" });
    expect(within(topics).queryByRole("button", { name: "My companies" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Saved searches" })).toBeInTheDocument();
  });

  it("opens the first role on a wide screen instead of an empty pane", async () => {
    setWideScreen(true);
    renderJobs();
    expect(await screen.findByRole("heading", { name: "Backend Engineer", level: 2 })).toBeInTheDocument();
    expect(screen.queryByText("Pick a role")).not.toBeInTheDocument();
    // Nothing to close into: the list and the role sit side by side.
    expect(screen.queryByRole("button", { name: "Close job details" })).not.toBeInTheDocument();
  });

  it("opens the role a link asks for, even when the list is already loaded", async () => {
    setWideScreen(true);
    supabase.setExtraJobs([{ id: 2, headline: "Robotics Engineer" }]);
    const client = newClient();
    const first = renderJobsWith(client, "/jobs");
    await screen.findByRole("heading", { name: "Backend Engineer", level: 2 });
    first.unmount();
    renderJobsWith(client, "/jobs?selected=2");
    expect(await screen.findByRole("heading", { name: "Robotics Engineer", level: 2 })).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole("heading", { level: 2, name: "Robotics Engineer" })).toBeInTheDocument();
  });

  it("keeps the open role in the address, so a refresh or Back reopens it", async () => {
    setWideScreen(true);
    supabase.setExtraJobs([{ id: 2, headline: "Robotics Engineer" }]);
    renderJobsWith(newClient(), "/jobs?selected=2");
    await screen.findByRole("heading", { name: "Robotics Engineer", level: 2 });
    await waitFor(() => expect(screen.getByTestId("address").textContent).toContain("selected=2"));
    fireEvent.click(screen.getByRole("button", { name: "Open details for Backend Engineer" }));
    await waitFor(() => expect(screen.getByTestId("address").textContent).toContain("selected=1"));
  });

  it("closes the role when a search leaves nothing, so no stray Apply stays on screen", async () => {
    setWideScreen(true);
    renderJobsWith(newClient(), "/jobs");
    const openRole = await screen.findByRole("heading", { name: "Backend Engineer", level: 2 });
    fireEvent.change(screen.getByLabelText("Search roles or companies"), { target: { value: "zzzz no such role" } });
    // Closing takes about half a second: typing delay, reload, fade-out. Watch this one heading, because searching
    // the whole page by role on every frame slows the page past the limit when all the tests run at once.
    await waitFor(() => expect(openRole).not.toBeInTheDocument(), { timeout: 3000 });
    expect(screen.queryByRole("heading", { name: "Backend Engineer", level: 2 })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Apply/ })).not.toBeInTheDocument();
  });

  it("keeps a linked role open though filters hide it, until you change the search", async () => {
    setWideScreen(true);
    supabase.setExtraJobs([{ id: 2, headline: "Older Robotics Role", published_at: new Date(Date.now() - 40 * 86_400_000).toISOString() }]);
    renderJobsWith(newClient(), "/jobs?selected=2");
    expect(await screen.findByRole("heading", { name: "Older Robotics Role", level: 2 })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search roles or companies"), { target: { value: "backend" } });
    expect(await screen.findByRole("heading", { name: "Backend Engineer", level: 2 })).toBeInTheDocument();
  });

  it("lets Enter and the arrow keys work normally on focused buttons, switches and menus", async () => {
    setWideScreen(true);
    renderJobsWith(newClient(), "/jobs");
    await screen.findByRole("heading", { name: "Backend Engineer", level: 2 });
    const save = screen.getByRole("button", { name: /^Save$/ });
    expect(fireEvent.keyDown(save, { key: "Enter" })).toBe(true);
    expect(fireEvent.keyDown(save, { key: "ArrowDown" })).toBe(true);
    // In the list itself, j/k and the arrows still move between roles.
    const row = screen.getByRole("button", { name: "Open details for Backend Engineer" });
    expect(fireEvent.keyDown(row, { key: "ArrowDown" })).toBe(false);
  });

  it("lists every role closing this week, however long ago it was posted", async () => {
    const inDays = (days: number) => {
      const d = new Date(Date.now() + days * 86_400_000);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    supabase.setExtraJobs([
      { id: 2, headline: "Long-open Robotics Role", application_deadline: inDays(6), published_at: new Date(Date.now() - 40 * 86_400_000).toISOString() },
    ]);
    renderJobsWith(newClient(), "/jobs?deadline=week");
    expect(await screen.findByRole("button", { name: "Open details for Long-open Robotics Role" })).toBeInTheDocument();
  });

  it("counts the safeguards that are actually on, and names every switch", async () => {
    renderJobsWith(newClient(), "/jobs");
    await screen.findByRole("button", { name: "Open details for Backend Engineer" });
    fireEvent.click(screen.getByRole("button", { name: "Open filters" }));
    expect(await screen.findByText("4 of 4 safeguards on")).toBeInTheDocument();
    for (const name of ["Hide 3+ years experience", "Hide consultancies", "Hide Swedish-required", "Hide citizenship-restricted"]) {
      fireEvent.click(screen.getByRole("switch", { name }));
    }
    expect(screen.getByText("0 of 4 safeguards on")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Remote only" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "Hide Swedish-required" }));
    expect(screen.getByText("1 of 4 safeguards on")).toBeInTheDocument();
  });

  it("says roles couldn't load instead of claiming there are none", async () => {
    supabase.failJobs();
    renderJobsWith(newClient(), "/jobs");
    expect(await screen.findByText("Roles couldn't load")).toBeInTheDocument();
    expect(screen.queryByText(/^0 roles/)).not.toBeInTheDocument();
  });

  it("leaves the list in front on a phone until you pick a role", async () => {
    renderJobs();
    await screen.findByRole("button", { name: "Open details for Backend Engineer" });
    expect(screen.queryByRole("heading", { name: "Backend Engineer", level: 2 })).not.toBeInTheDocument();
  });

  it("shows 20 roles, then 20 more at a time, instead of pages", async () => {
    supabase.setExtraJobs(
      Array.from({ length: 24 }, (_, index) => ({
        id: 100 + index,
        headline: `Developer ${index + 1}`,
        employer_name: `Firm ${index + 1}`,
        company_canonical: `firm ${index + 1}`,
        source_url: `https://firm${index + 1}.example/jobs/${index}`,
      })),
    );
    renderJobs();
    await screen.findByRole("button", { name: "Open details for Backend Engineer" });
    expect(screen.getAllByRole("button", { name: /^Open details for / })).toHaveLength(20);
    expect(screen.queryByRole("button", { name: "Next page" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show 5 more" }));
    expect(screen.getAllByRole("button", { name: /^Open details for / })).toHaveLength(25);
    expect(screen.queryByRole("button", { name: /^Show \d+ more$/ })).not.toBeInTheDocument();
    supabase.setExtraJobs([]);
  });

  it("keeps one filled button in the role: Apply; I applied is plain text, and no follow star", async () => {
    renderJobs("/jobs?selected=1");
    expect(await screen.findByRole("heading", { name: "Backend Engineer", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "I applied" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Follow / })).not.toBeInTheDocument();
  });

  it("says when you applied, in place of I applied", async () => {
    supabase.setApplications([{ job_id: 1, applied_at: new Date().toISOString() }]);
    renderJobs("/jobs?selected=1");
    expect(await screen.findByText(/^Applied ✓ \d{1,2} [A-Z][a-z]{2}$/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "I applied" })).not.toBeInTheDocument();
  });

  it("does not claim zero matches while jobs are still loading", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText("Finding roles…")).toBeInTheDocument();
    expect(screen.queryByText(/^0 jobs match/)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Finding roles…")).not.toBeInTheDocument());
  });

  it("opens a populated job detail panel without crashing", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    const jobTitle = await screen.findByText("Backend Engineer");
    fireEvent.click(jobTitle);

    const fit = await screen.findByTestId("fit-line");
    expect(fit.textContent).toMatch(/^(Good fit|Possible fit|Stretch)/);
    // Only the job's own skills count: Kubernetes is missing from the CV; words from the ad's prose never are.
    expect(fit).toHaveTextContent("Missing: kubernetes");
    expect(screen.queryByRole("button", { name: "Show keyword analysis" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Job description" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Key facts" })).toBeInTheDocument();
    expect(screen.getByText("Build reliable backend services.")).toBeInTheDocument();
  });

  it("keeps card actions separate and supports keyboard detail navigation", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    const openDetails = await screen.findByRole("button", { name: "Open details for Backend Engineer" });
    const hideJob = screen.getByRole("button", { name: "Hide Backend Engineer" });
    expect(openDetails.contains(hideJob)).toBe(false);

    fireEvent.keyDown(openDetails, { key: "Enter" });
    expect(await screen.findByRole("heading", { name: "Backend Engineer", level: 2 })).toBeInTheDocument();
    const applyLink = screen.getByRole("link", { name: "Apply" });
    expect(applyLink.querySelector("button")).toBeNull();
    expect(screen.getByTestId("fact-posted")).toHaveTextContent(/^2 days ago$/);

    fireEvent.click(screen.getByRole("button", { name: "Close job details" }));
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Backend Engineer", level: 2 })).not.toBeInTheDocument();
    });
  });

  it("opens detail panel from ?selected= deep link", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter initialEntries={["/jobs?selected=1"]}>
        <QueryClientProvider client={queryClient}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Backend Engineer", level: 2 })).toBeInTheDocument();
    expect(screen.getByText("Build reliable backend services.")).toBeInTheDocument();
  });

  it("hides fit meter when no résumé is available", async () => {
    supabase.setResumeRows([]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    await screen.findByText("Backend Engineer");
    expect(screen.queryByLabelText(/fit,/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Backend Engineer"));
    expect(await screen.findByRole("heading", { name: "Backend Engineer", level: 2 })).toBeInTheDocument();
    expect(screen.queryByLabelText(/fit,/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Check your fit/i })).toBeInTheDocument();
  });

  it("restores search filters from the URL", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter initialEntries={["/jobs?q=backend&language=en&remote=true&confirmed=true"]}>
        <QueryClientProvider client={queryClient}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByDisplayValue("backend")).toBeInTheDocument();
    expect(screen.getByText("Language: English")).toBeInTheDocument();
    expect(screen.getByText("Remote only")).toBeInTheDocument();
  });

  it("offers inline résumé upload when no résumé is available", async () => {
    supabase.setResumeRows([]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByText("Backend Engineer"));
    fireEvent.click(await screen.findByRole("button", { name: "Check your fit" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Add a résumé")).toBeInTheDocument();
  });

  it("hides roles older than two weeks until you ask for older ones", async () => {
    supabase.setJobPublishedAt(new Date(Date.now() - 40 * 86_400_000).toISOString());
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Show older roles" }));
    expect(await screen.findByRole("button", { name: "Open details for Backend Engineer" })).toBeInTheDocument();
  });

  it("shows a top pick once: in Top picks, not again in the list below", async () => {
    window.localStorage.removeItem("swejobs:picks-hidden");
    supabase.setExtraJobs([
      {
        id: 7,
        headline: "Graduate Software Engineer",
        employer_name: "Arm",
        company_canonical: "arm",
        source_url: "https://arm.com/jobs/7",
        is_grad_program: true,
        career_stage: "graduate",
        years_required_min: null,
      },
      {
        id: 8,
        headline: "Platform Developer",
        employer_name: "Small Co",
        company_canonical: "small co",
        company_tier: null,
        source_url: "https://small.example/jobs/8",
        career_stage: "unknown",
        career_stage_confidence: 0,
        years_required_min: null,
      },
    ]);
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    const picks = await screen.findByRole("list", { name: "Top picks" });
    expect(within(picks).getByText("Graduate Software Engineer")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Open details for Platform Developer" })).toBeInTheDocument();
    for (const title of ["Graduate Software Engineer", "Backend Engineer", "Platform Developer"]) {
      const inPicks = within(picks).queryAllByText(title).length;
      const inList = screen.queryAllByRole("button", { name: `Open details for ${title}` }).length;
      expect(inPicks + inList).toBe(1);
    }
    supabase.setExtraJobs([]);
  });

  it("tags a Swedish-language ad in the list so you check before applying", async () => {
    supabase.setExtraJobs([
      { id: 5, headline: "Mjukvaruutvecklare inom AI", employer_name: "AFRY", company_canonical: "afry", company_tier: null, source_url: "https://afry.com/jobs/5", reason_codes: ["lang:sv"] },
    ]);
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    const row = await screen.findByRole("button", { name: "Open details for Mjukvaruutvecklare inom AI" });
    expect(within(row).getByText("Check: may need Swedish")).toBeInTheDocument();

    // The source's language field says English; the facts must not contradict the tag.
    fireEvent.keyDown(row, { key: "Enter" });
    expect(await screen.findByTestId("fact-language")).toHaveTextContent("Swedish");
    supabase.setExtraJobs([]);
  });

  it("does not label roles without a stated years requirement as no-experience", async () => {
    supabase.setJobPublishedAt(new Date(Date.now() - 2 * 86_400_000).toISOString());
    supabase.setExtraJobs([
      {
        id: 4,
        headline: "Platform Developer",
        employer_name: "Nordnet",
        company_canonical: "nordnet",
        source_url: "https://nordnet.se/jobs/4",
        published_at: new Date(Date.now() - 86_400_000).toISOString(),
        career_stage: "unknown",
        career_stage_confidence: 0,
        years_required_min: null,
        is_grad_program: false,
      },
    ]);
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    await screen.findByRole("button", { name: "Open details for Platform Developer" });
    const order = screen
      .getAllByRole("button", { name: /^Open details for / })
      .map((button) => button.getAttribute("aria-label"));
    expect(order).toEqual(["Open details for Backend Engineer", "Open details for Platform Developer"]);
    expect(screen.queryByText("No experience")).not.toBeInTheDocument();
    supabase.setExtraJobs([]);
  });

  it("lists a role that comes after the first 1,000", async () => {
    supabase.setExtraJobs([
      ...Array.from({ length: 1000 }, (_, index) => ({ id: index + 2, headline: `Older Role ${index}`, published_at: new Date(Date.now() - 40 * 86_400_000).toISOString() })),
      { id: 5000, headline: "Late Arrival Developer", company_canonical: "late", employer_name: "Late AB", source_url: "https://late.example/5000", published_at: new Date(Date.now() - 3_600_000).toISOString() },
    ]);
    renderJobs();
    expect(await screen.findByText("Late Arrival Developer", {}, { timeout: 3000 })).toBeInTheDocument();
    supabase.setExtraJobs([]);
  });

  it("lists no-experience roles first within the same week and hides senior ones", async () => {
    supabase.setJobPublishedAt(new Date(Date.now() - 2 * 86_400_000).toISOString());
    supabase.setExtraJobs([
      {
        id: 2,
        headline: "Graduate Developer",
        employer_name: "Volvo",
        company_canonical: "volvo",
        source_url: "https://volvo.com/jobs/2",
        published_at: new Date(Date.now() - 3 * 86_400_000).toISOString(),
        career_stage: "graduate",
        years_required_min: 0,
        is_grad_program: true,
      },
      {
        id: 3,
        headline: "Senior Platform Engineer",
        employer_name: "Acme",
        company_canonical: "acme",
        source_url: "https://acme.com/jobs/3",
        published_at: new Date(Date.now() - 86_400_000).toISOString(),
        career_stage: "senior",
        years_required_min: 5,
      },
    ]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <Jobs />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    await screen.findByRole("button", { name: "Open details for Graduate Developer" });
    const order = screen
      .getAllByRole("button", { name: /^Open details for / })
      .map((button) => button.getAttribute("aria-label"));
    expect(order).toEqual(["Open details for Graduate Developer", "Open details for Backend Engineer"]);
    expect(screen.getByText("No experience")).toBeInTheDocument();
    supabase.setExtraJobs([]);
  });
});
