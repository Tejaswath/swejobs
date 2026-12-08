import { useQuery } from "@tanstack/react-query";

import { fetchFreshRoles } from "@/lib/freshRoles";

/** Fresh startup roles from Hacker News; fetched by the browser, refreshed every 30 minutes. */
export function useFreshRoles() {
  return useQuery({
    queryKey: ["fresh-startup-roles"],
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
    queryFn: () => fetchFreshRoles(),
  });
}
