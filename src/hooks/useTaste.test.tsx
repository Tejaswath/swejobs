import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ user: null as { id: string } | null, failInsert: false, insertDelayMs: 0 }));
const toast = vi.fn();

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: state.user }) }));
// The dev demo client is an in-memory Supabase: real filters, inserts and deletes, no network.
vi.mock("@/integrations/supabase/client", async () => {
  const { createDemoClient } = await import("@/integrations/supabase/demo");
  const demo = createDemoClient({ from: () => Promise.reject(new Error("not a demo table")) } as never) as unknown as { from: (table: string) => object };
  return {
    supabase: {
      from(table: string) {
        const query = demo.from(table) as object;
        return new Proxy(query, {
          get(target, prop, receiver) {
            if (prop === "insert" && state.failInsert) return async () => ({ error: { message: "new row violates row-level security policy" } });
            if (prop === "insert" && state.insertDelayMs) {
              const insert = Reflect.get(target, prop, receiver) as (...args: unknown[]) => PromiseLike<unknown>;
              return (...args: unknown[]) => new Promise((resolve) => setTimeout(resolve, state.insertDelayMs)).then(() => insert.apply(target, args));
            }
            return Reflect.get(target, prop, receiver);
          },
        });
      },
    },
  };
});

import { useTaste } from "@/hooks/useTaste";
import { supabase } from "@/integrations/supabase/client";
import { tasteMatch } from "@/lib/taste";

type DemoTable = {
  select: (columns: string) => { eq: (column: string, value: string) => Promise<{ data: Array<Record<string, unknown>> }> };
  insert: (row: object) => Promise<unknown>;
  delete: () => { eq: (column: string, value: string) => Promise<unknown> };
};
const db = supabase as unknown as { from: (table: string) => DemoTable };

const USER = "user-1";
const SOLUTIONS = { id: 42, headline: "Solutions Engineer", employer_name: "Acme Labs", source_url: "https://acme.dev/jobs/42", role_family: null };

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
let client: QueryClient;

async function rows(table: string) {
  const { data } = await db.from(table).select("*").eq("user_id", USER);
  return data;
}

beforeEach(async () => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  state.user = null;
  state.failInsert = false;
  state.insertDelayMs = 0;
  toast.mockReset();
  for (const table of ["job_feedback_events", "applications"]) {
    await db.from(table).delete().eq("user_id", USER);
  }
});

describe("useTaste", () => {
  it("has no taste when signed out, so visitors never see 'Your kind of role'", () => {
    const { result } = renderHook(() => useTaste(), { wrapper });
    expect(result.current.taste).toBeNull();
    expect(result.current.likedIds.size).toBe(0);
    expect(result.current.signedIn).toBe(false);
  });

  it("likes a role: keeps its title, marks it liked, and moves similar roles up", async () => {
    state.user = { id: USER };
    const { result } = renderHook(() => useTaste(), { wrapper });
    await waitFor(() => expect(result.current.taste).not.toBeNull());

    act(() => result.current.toggleLike(SOLUTIONS));

    await waitFor(() => expect(result.current.likedIds.has(42)).toBe(true));
    expect(await rows("job_feedback_events")).toEqual([
      expect.objectContaining({ job_id: 42, signal_type: "like", job_title: "Solutions Engineer", employer_name: "Acme Labs", job_external_key: "https://acme.dev/jobs/42" }),
    ]);
    expect(tasteMatch({ headline: "Senior Solutions Engineer", employer_name: "Other AB" }, result.current.taste).reason).toBe("liked");
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "You'll see more roles like this" }));
  });

  it("unliking removes your like and nothing else", async () => {
    state.user = { id: USER };
    await db.from("job_feedback_events").insert({
      user_id: USER,
      job_id: 7,
      signal_type: "hide",
      job_external_key: "job:7",
      job_title: "QA Engineer",
    });
    const { result } = renderHook(() => useTaste(), { wrapper });
    await waitFor(() => expect(result.current.taste).not.toBeNull());

    act(() => result.current.toggleLike(SOLUTIONS));
    await waitFor(() => expect(result.current.likedIds.has(42)).toBe(true));
    act(() => result.current.toggleLike(SOLUTIONS));
    await waitFor(() => expect(result.current.likedIds.has(42)).toBe(false));

    expect((await rows("job_feedback_events")).map((row) => row.signal_type)).toEqual(["hide"]);
  });

  it("a quick second click waits for the first save, so an undo sticks", async () => {
    state.user = { id: USER };
    state.insertDelayMs = 400;
    const { result } = renderHook(() => useTaste(), { wrapper });
    await waitFor(() => expect(result.current.taste).not.toBeNull());

    act(() => result.current.toggleLike(SOLUTIONS));
    await waitFor(() => expect(result.current.likedIds.has(42)).toBe(true));
    act(() => result.current.toggleLike(SOLUTIONS));

    await new Promise((resolve) => setTimeout(resolve, 700));
    await waitFor(() => expect(result.current.likedIds.has(42)).toBe(false));
    expect((await rows("job_feedback_events")).filter((row) => row.signal_type === "like")).toEqual([]);
  });

  it("a failed save takes the heart back and says so", async () => {
    state.user = { id: USER };
    state.failInsert = true;
    const { result } = renderHook(() => useTaste(), { wrapper });
    await waitFor(() => expect(result.current.taste).not.toBeNull());

    act(() => result.current.toggleLike(SOLUTIONS));

    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Couldn't save that", variant: "destructive" })));
    expect(result.current.likedIds.has(42)).toBe(false);
  });

  it("a like made while the page is still loading keeps your applications in the picture", async () => {
    state.user = { id: USER };
    await db.from("applications").insert({
      user_id: USER,
      job_title: "QA Engineer",
      company: "Northwind",
      applied_at: new Date().toISOString(),
    });
    const { result } = renderHook(() => useTaste(), { wrapper });

    act(() => result.current.toggleLike(SOLUTIONS));

    await waitFor(() => expect(result.current.likedIds.has(42)).toBe(true));
    // The application to Northwind counts once the like settles.
    await waitFor(() => expect(tasteMatch({ headline: "QA Engineer", employer_name: "Northwind" }, result.current.taste).score).toBeGreaterThan(0));
  });
});
