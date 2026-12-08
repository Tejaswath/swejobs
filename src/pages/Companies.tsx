import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Building2, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { AppLayout } from "@/components/AppLayout";
import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { buildCompanyDirectory, countByCompany, type CompanyListing } from "@/lib/companies";
import { companyRegistry } from "@/lib/companyRegistry";
import { cn } from "@/lib/utils";

type Filter = "hiring" | "direct" | "consultancy" | "all";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "hiring", label: "Hiring now" },
  { id: "direct", label: "Direct from careers sites" },
  { id: "consultancy", label: "Consultancies" },
  { id: "all", label: "All" },
];

const PAGE = 48;

function matchesFilter(company: CompanyListing, filter: Filter): boolean {
  if (filter === "hiring") return company.openRoles > 0;
  if (filter === "direct") return company.direct;
  if (filter === "consultancy") return company.consultancy;
  return true;
}

export default function Companies() {
  const [filter, setFilter] = useState<Filter>("hiring");
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    document.title = "Companies | SweJobs";
  }, []);

  // Two short columns for relevant, active roles only; cached for 10 minutes to keep egress low.
  const countsQuery = useQuery({
    queryKey: ["company-open-roles"],
    staleTime: 600_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs")
        .select("company_canonical, employer_name")
        .eq("is_active", true)
        .eq("is_noise", false)
        .eq("is_target_role", true)
        .limit(5000);
      if (error) throw error;
      return countByCompany((data ?? []) as Array<{ company_canonical: string | null; employer_name: string | null }>);
    },
  });

  const directory = useMemo(
    () => buildCompanyDirectory(companyRegistry, countsQuery.data ?? new Map()),
    [countsQuery.data],
  );

  const counts = useMemo(() => {
    const result: Record<Filter, number> = { hiring: 0, direct: 0, consultancy: 0, all: directory.length };
    for (const company of directory) {
      if (company.openRoles > 0) result.hiring += 1;
      if (company.direct) result.direct += 1;
      if (company.consultancy) result.consultancy += 1;
    }
    return result;
  }, [directory]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return directory.filter(
      (company) => matchesFilter(company, filter) && (!needle || company.name.toLowerCase().includes(needle)),
    );
  }, [directory, filter, search]);

  useEffect(() => setShown(PAGE), [filter, search]);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Companies</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {countsQuery.isLoading
              ? "Counting open roles…"
              : `${counts.hiring} companies are hiring for roles like yours right now.`}
          </p>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="-mx-4 flex min-w-0 gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:px-0"
            role="tablist"
            aria-label="Filter companies"
          >
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={filter === item.id}
                onClick={() => setFilter(item.id)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors",
                  filter === item.id
                    ? "border-primary/30 bg-brand-soft font-medium text-primary"
                    : "border-border text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {item.label}
                <span className="text-xs tabular-nums opacity-70">{counts[item.id]}</span>
              </button>
            ))}
          </div>
          <div className="relative lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search companies"
              aria-label="Search companies"
              className="pl-9"
            />
          </div>
        </div>

        {countsQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 9 }, (_, index) => (
              <div key={index} className="h-[76px] animate-pulse rounded-xl border border-border bg-card" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-border px-6 py-14 text-center">
            <Building2 className="mb-3 h-7 w-7 text-muted-foreground" />
            <p className="font-medium">No companies match</p>
            <p className="mt-1 text-sm text-muted-foreground">Try another name or switch to All.</p>
          </div>
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Companies">
              {visible.slice(0, shown).map((company) => (
                <li
                  key={company.key}
                  className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-card transition-shadow hover:shadow-raised"
                >
                  <CompanyAvatar name={company.name} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-medium">
                      <span className="truncate">{company.name}</span>
                      {company.direct ? (
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-success"
                          title="Synced directly from their careers site"
                          aria-label="Synced directly from their careers site"
                        />
                      ) : null}
                    </p>
                    {company.openRoles > 0 ? (
                      <Link
                        to={`/jobs?lens=broad&q=${encodeURIComponent(company.name)}`}
                        className="text-sm text-primary hover:underline"
                      >
                        {company.openRoles} open {company.openRoles === 1 ? "role" : "roles"}
                      </Link>
                    ) : (
                      <p className="text-sm text-muted-foreground">No matching roles right now</p>
                    )}
                  </div>
                  {company.careersUrl ? (
                    <Button
                      asChild
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-muted-foreground opacity-70 group-hover:opacity-100"
                    >
                      <a
                        href={company.careersUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${company.name} careers site`}
                        title="Open their careers site"
                      >
                        <ArrowUpRight className="h-4 w-4" />
                      </a>
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
            {visible.length > shown ? (
              <div className="flex justify-center">
                <Button variant="outline" onClick={() => setShown((value) => value + PAGE)}>
                  Show more ({visible.length - shown})
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </AppLayout>
  );
}
