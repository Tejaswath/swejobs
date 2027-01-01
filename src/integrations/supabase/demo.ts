/**
 * Dev-only demo mode: a signed-in session with sample pipeline data, so signed-in screens can be
 * designed and checked locally without a real account. Public data (jobs) still comes from the real
 * project with the anon key. Enabled only when `import.meta.env.DEV` and localStorage
 * `swejobs.demo` is "1". Nothing here is reachable in a production build.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;

const DEMO_USER_ID = "00000000-0000-4000-8000-000000000001";
const now = Date.now();
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();
const dateIn = (days: number) => new Date(now + days * 86_400_000).toISOString().slice(0, 10);

const DEMO_USER = {
  id: DEMO_USER_ID,
  email: "demo@swejobs.local",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: { search_deadline: dateIn(67) } as Record<string, unknown>,
  created_at: daysAgo(60),
};

const DEMO_SESSION = {
  access_token: "demo",
  refresh_token: "demo",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(now / 1000) + 3600,
  user: DEMO_USER,
};

function application(id: string, company: string, job_title: string, status: string, applied: number, updated: number, extra: Row = {}): Row {
  return {
    id,
    user_id: DEMO_USER_ID,
    company,
    job_title,
    status,
    applied_at: daysAgo(applied),
    updated_at: daysAgo(updated),
    created_at: daysAgo(applied),
    job_id: null,
    job_url: `https://example.com/jobs/${id}`,
    notes: null,
    source: "manual",
    status_history: [],
    ats_score: null,
    ats_keywords_json: [],
    ats_job_description: null,
    request_id: null,
    resume_label: null,
    resume_version_id: null,
    ...extra,
  };
}

function trackedJob(id: number, headline: string, employer_name: string, municipality: string, savedDaysAgo: number): Row {
  return {
    id,
    user_id: DEMO_USER_ID,
    job_id: 900000 + id,
    status: "saved",
    notes: null,
    created_at: daysAgo(savedDaysAgo),
    updated_at: daysAgo(savedDaysAgo),
    jobs: { id: 900000 + id, headline, employer_name, municipality, source_url: `https://example.com/postings/${id}` },
  };
}

function seed(): Record<string, Row[]> {
  return {
    applications: [
      application("a1", "Spotify", "Backend Engineer, Platform", "interviewing", 12, 2, { notes: "Tech screen went well. System design next." }),
      application("a2", "Klarna", "Software Engineer, Payments", "applied", 9, 9),
      application("a3", "King", "Graduate Software Engineer", "applied", 2, 2),
      application("a4", "Ericsson", "Cloud RAN Developer", "oa", 6, 1),
      application("a5", "Volvo Cars", "Frontend Developer", "offer", 30, 3),
      application("a6", "Mentimeter", "Product Engineer", "rejected", 21, 10),
      application("a7", "Sinch", "Junior Backend Developer", "applied", 0, 0),
      application("a8", "Tink", "Data Engineer", "withdrawn", 40, 40),
    ],
    tracked_jobs: [
      trackedJob(1, "Junior Java Developer", "Agile Resources AB", "Göteborg", 1),
      trackedJob(2, "Graduate GPU Verification Engineer", "Arm", "Lund", 3),
      trackedJob(3, "AI Engineer, Copilot Studio", "Avanade Sweden AB", "Stockholm", 5),
    ],
    recruiters: [
      { id: "r1", user_id: DEMO_USER_ID, name: "Anna Lindqvist", title: "Technical Recruiter", company: "Spotify", email: "anna@example.com", linkedin_url: null, notes: null, created_at: daysAgo(10), updated_at: daysAgo(2) },
      { id: "r2", user_id: DEMO_USER_ID, name: "Johan Berg", title: "Engineering Manager", company: "Klarna", email: "johan@example.com", linkedin_url: null, notes: null, created_at: daysAgo(8), updated_at: daysAgo(8) },
      { id: "r3", user_id: DEMO_USER_ID, name: "Sara Ek", title: "Talent Partner", company: "King", email: null, linkedin_url: "https://linkedin.com/in/example", notes: null, created_at: daysAgo(1), updated_at: daysAgo(1) },
    ],
    outreach_touches: [
      { id: "t1", user_id: DEMO_USER_ID, recruiter_id: "r1", application_id: "a1", channel: "email", message: "Hi Anna…", sent_at: daysAgo(10), follow_up_on: dateIn(-3), replied_at: daysAgo(4), created_at: daysAgo(10) },
      { id: "t2", user_id: DEMO_USER_ID, recruiter_id: "r2", application_id: "a2", channel: "email", message: "Hi Johan…", sent_at: daysAgo(8), follow_up_on: dateIn(-1), replied_at: null, created_at: daysAgo(8) },
    ],
    email_templates: [],
    resume_versions: [],
    saved_searches: [],
    watched_companies: [],
    user_profile: [],
    user_skills: [],
    profile_facts: [],
    in_app_alerts: [],
    email_logs: [],
    user_ranking_state: [],
    job_feedback_events: [],
  };
}

type Filter = (row: Row) => boolean;

function compare(a: unknown, b: unknown) {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return String(a) < String(b) ? -1 : 1;
}

class DemoQuery implements PromiseLike<{ data: unknown; error: null; count: number | null }> {
  private filters: Filter[] = [];
  private orders: Array<{ column: string; ascending: boolean }> = [];
  private limitCount: number | null = null;
  private rangeFrom: number | null = null;
  private rangeTo: number | null = null;
  private mode: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private payload: Row[] = [];
  private patch: Row = {};
  private onConflict: string[] = ["id"];
  private singleMode: "none" | "single" | "maybe" = "none";
  private wantCount = false;
  private headOnly = false;

  constructor(private store: Record<string, Row[]>, private table: string) {}

  select(_columns?: string, options?: { count?: string; head?: boolean }) {
    if (options?.count) this.wantCount = true;
    if (options?.head) this.headOnly = true;
    return this;
  }
  insert(rows: Row | Row[]) {
    this.mode = "insert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }
  upsert(rows: Row | Row[], options?: { onConflict?: string }) {
    this.mode = "upsert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    if (options?.onConflict) this.onConflict = options.onConflict.split(",").map((part) => part.trim());
    return this;
  }
  update(patch: Row) {
    this.mode = "update";
    this.patch = patch;
    return this;
  }
  delete() {
    this.mode = "delete";
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push((row) => row[column] === value);
    return this;
  }
  neq(column: string, value: unknown) {
    this.filters.push((row) => row[column] !== value);
    return this;
  }
  in(column: string, values: unknown[]) {
    this.filters.push((row) => values.includes(row[column]));
    return this;
  }
  is(column: string, value: unknown) {
    this.filters.push((row) => (row[column] ?? null) === value);
    return this;
  }
  gte(column: string, value: unknown) {
    this.filters.push((row) => compare(row[column], value) >= 0);
    return this;
  }
  lte(column: string, value: unknown) {
    this.filters.push((row) => compare(row[column], value) <= 0);
    return this;
  }
  gt(column: string, value: unknown) {
    this.filters.push((row) => compare(row[column], value) > 0);
    return this;
  }
  lt(column: string, value: unknown) {
    this.filters.push((row) => compare(row[column], value) < 0);
    return this;
  }
  order(column: string, options?: { ascending?: boolean }) {
    this.orders.push({ column, ascending: options?.ascending ?? true });
    return this;
  }
  limit(count: number) {
    this.limitCount = count;
    return this;
  }
  range(from: number, to: number) {
    this.rangeFrom = from;
    this.rangeTo = to;
    return this;
  }
  single() {
    this.singleMode = "single";
    return this;
  }
  maybeSingle() {
    this.singleMode = "maybe";
    return this;
  }
  // Filters the demo does not model are accepted and ignored.
  ilike() { return this; }
  like() { return this; }
  or() { return this; }
  not() { return this; }
  contains() { return this; }
  overlaps() { return this; }
  textSearch() { return this; }
  match() { return this; }
  filter() { return this; }
  abortSignal() { return this; }
  returns() { return this; }

  private matches(row: Row) {
    return this.filters.every((filter) => filter(row));
  }

  private run(): { data: unknown; error: null; count: number | null } {
    const rows = (this.store[this.table] ??= []);
    let result: Row[] = [];
    if (this.mode === "insert" || this.mode === "upsert") {
      for (const input of this.payload) {
        const existing =
          this.mode === "upsert"
            ? rows.find((row) => this.onConflict.every((column) => input[column] !== undefined && row[column] === input[column]))
            : undefined;
        if (existing) {
          Object.assign(existing, input, { updated_at: new Date().toISOString() });
          result.push(existing);
        } else {
          const created: Row = {
            id: typeof input.id !== "undefined" ? input.id : crypto.randomUUID(),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            user_id: DEMO_USER_ID,
            // The real table fills these in itself.
            ...(this.table === "applications" ? { applied_at: new Date().toISOString(), status_history: [], ats_keywords_json: [] } : {}),
            ...input,
          };
          rows.push(created);
          result.push(created);
        }
      }
    } else if (this.mode === "update") {
      result = rows.filter((row) => this.matches(row));
      result.forEach((row) => Object.assign(row, this.patch));
    } else if (this.mode === "delete") {
      result = rows.filter((row) => this.matches(row));
      this.store[this.table] = rows.filter((row) => !this.matches(row));
    } else {
      result = rows.filter((row) => this.matches(row));
      for (const { column, ascending } of [...this.orders].reverse()) {
        result = [...result].sort((a, b) => (ascending ? 1 : -1) * compare(a[column], b[column]));
      }
      if (this.rangeFrom !== null && this.rangeTo !== null) result = result.slice(this.rangeFrom, this.rangeTo + 1);
      if (this.limitCount !== null) result = result.slice(0, this.limitCount);
    }
    const copy = result.map((row) => structuredClone(row));
    const count = this.wantCount ? copy.length : null;
    if (this.headOnly) return { data: null, error: null, count };
    if (this.singleMode !== "none") return { data: copy[0] ?? null, error: null, count };
    return { data: copy, error: null, count };
  }

  then<TResult1 = { data: unknown; error: null; count: number | null }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: null; count: number | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve()
      .then(() => this.run())
      .then(onfulfilled, onrejected);
  }
}

export function isDemoModeEnabled(): boolean {
  if (!import.meta.env.DEV || typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem("swejobs.demo") === "1";
  } catch {
    return false;
  }
}

export function createDemoClient<T extends SupabaseClient>(real: T): T {
  const store = seed();
  const userTables = new Set(Object.keys(store));
  const listeners = new Set<(event: string, session: unknown) => void>();
  const auth = {
    getSession: async () => ({ data: { session: DEMO_SESSION }, error: null }),
    getUser: async () => ({ data: { user: DEMO_USER }, error: null }),
    onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
      listeners.add(callback);
      window.setTimeout(() => callback("INITIAL_SESSION", DEMO_SESSION), 0);
      return { data: { subscription: { unsubscribe: () => void listeners.delete(callback) } } };
    },
    // Profile settings kept on the account (the search deadline): in-memory for the demo.
    updateUser: async ({ data }: { data?: Record<string, unknown> }) => {
      DEMO_USER.user_metadata = { ...DEMO_USER.user_metadata, ...(data ?? {}) };
      const session = { ...DEMO_SESSION, user: { ...DEMO_USER } };
      listeners.forEach((listener) => listener("USER_UPDATED", session));
      return { data: { user: DEMO_USER }, error: null };
    },
    signOut: async () => {
      window.localStorage.removeItem("swejobs.demo");
      window.location.assign("/");
      return { error: null };
    },
    signInWithPassword: async () => ({ data: { session: DEMO_SESSION, user: DEMO_USER }, error: null }),
  };
  return new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === "auth") return auth;
      if (prop === "from") {
        return (table: string) => (userTables.has(table) ? new DemoQuery(store, table) : target.from(table));
      }
      if (prop === "rpc") return async () => ({ data: [], error: null });
      if (prop === "functions") return { invoke: async () => ({ data: null, error: new Error("Not available in demo mode") }) };
      return Reflect.get(target, prop, receiver);
    },
  });
}
