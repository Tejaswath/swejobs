import { useCallback, useSyncExternalStore } from "react";

/** Roles you marked "Not relevant". Shared by Today and Explore so a hidden role disappears everywhere. */
export const HIDDEN_JOBS_KEY = "swejobs.jobs.hidden-ids";

const listeners = new Set<() => void>();
let cache: { raw: string | null; ids: Set<number> } | null = null;

function read(): Set<number> {
  const raw = typeof window === "undefined" ? null : window.localStorage.getItem(HIDDEN_JOBS_KEY);
  if (cache && cache.raw === raw) return cache.ids;
  let ids = new Set<number>();
  try {
    const parsed = raw ? (JSON.parse(raw) as unknown[]) : [];
    ids = new Set(parsed.filter((value): value is number => typeof value === "number" && Number.isFinite(value)));
  } catch {
    ids = new Set<number>();
  }
  cache = { raw, ids };
  return ids;
}

function write(ids: Set<number>) {
  if (typeof window !== "undefined") window.localStorage.setItem(HIDDEN_JOBS_KEY, JSON.stringify(Array.from(ids)));
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === HIDDEN_JOBS_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const EMPTY = new Set<number>();

export function useHiddenJobs() {
  const hiddenIds = useSyncExternalStore(subscribe, read, () => EMPTY);
  const hide = useCallback((jobId: number) => {
    const next = new Set(read());
    next.add(jobId);
    write(next);
  }, []);
  const unhide = useCallback((jobId: number) => {
    const next = new Set(read());
    next.delete(jobId);
    write(next);
  }, []);
  const clear = useCallback(() => write(new Set()), []);
  return { hiddenIds, hide, unhide, clear };
}
