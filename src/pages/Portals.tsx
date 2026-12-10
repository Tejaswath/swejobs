import { useEffect } from "react";
import { ArrowUpRight, Search } from "lucide-react";

import { AppLayout } from "@/components/AppLayout";
import { ExploreLenses } from "@/components/explore/ExploreLenses";
import { useAuth } from "@/hooks/useAuth";
import { COUNTRIES } from "@/lib/jobCountry";
import { ATS_SEARCHES, PORTAL_GROUPS, PORTALS_VERIFIED_AT, type Portal } from "@/lib/portals";
import { handCheckCompanies, sectorLabel } from "@/lib/targetCompanies";

function PortalRow({ portal }: { portal: Portal }) {
  return (
    <li>
      <a
        href={portal.url}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex items-baseline justify-between gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="min-w-0">
          <span className="text-sm font-medium text-foreground">{portal.name}</span>
          {portal.note ? <span className="ml-2 text-meta text-muted-foreground">{portal.note}</span> : null}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {portal.inSweJobs ? <span className="text-micro text-muted-foreground">In SweJobs</span> : null}
          <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-colors group-hover:text-foreground" aria-hidden />
        </span>
      </a>
    </li>
  );
}

export default function Portals() {
  const { user } = useAuth();
  useEffect(() => {
    document.title = "Other job boards | SweJobs";
  }, []);
  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="font-serif text-page">Explore</h1>
          <ExploreLenses current="elsewhere" signedIn={!!user} />
        </div>
        <p className="mt-1 max-w-2xl text-meta text-muted-foreground">
          Other job boards worth checking, Nordics first.
        </p>

        <section className="mt-6 rounded-xl border border-border p-4" aria-labelledby="ats-search">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" aria-hidden />
            <h2 id="ats-search" className="text-sm font-medium">
              Search every company jobs board at once
            </h2>
          </div>
          <p className="mt-1 text-meta text-muted-foreground">
            Junior roles posted this week on Greenhouse, Lever, Ashby and more.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {ATS_SEARCHES.map((search) => (
              <a
                key={search.label}
                href={search.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-sm transition-colors hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {search.label}
                <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              </a>
            ))}
          </div>
        </section>

        <div className="mt-8 grid gap-x-8 gap-y-8 md:grid-cols-2">
          {PORTAL_GROUPS.map((group) => (
            <section key={group.key} aria-labelledby={`portals-${group.key}`}>
              <h2 id={`portals-${group.key}`} className="px-3 text-2xs font-medium text-muted-foreground">
                {group.title}
              </h2>
              <ul className="mt-1">
                {group.portals.map((portal) => (
                  <PortalRow key={portal.url} portal={portal} />
                ))}
              </ul>
            </section>
          ))}
        </div>

        <section className="mt-10" aria-labelledby="check-by-hand">
          <h2 id="check-by-hand" className="px-3 text-2xs font-medium text-muted-foreground">
            Check by hand
          </h2>
          <p className="mt-1 px-3 text-meta text-muted-foreground">
            Companies you want that have no free jobs feed. Their roles don't reach Explore on their own, so look in on their careers pages.
          </p>
          <ul className="mt-2 grid gap-x-8 md:grid-cols-2">
            {handCheckCompanies().map((company) => (
              <PortalRow
                key={company.key}
                portal={{
                  name: company.name,
                  url: company.careersUrl,
                  note: [COUNTRIES.find((country) => country.code === company.country)?.label, ...company.sectors.map(sectorLabel)].join(" · "),
                }}
              />
            ))}
          </ul>
        </section>

        <p className="mt-8 border-t border-border pt-4 text-micro text-muted-foreground">
          Links checked {new Date(PORTALS_VERIFIED_AT).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.
          LinkedIn, Glassdoor and most of these boards have no free feed, so they open in a new tab instead of showing up in Explore.
        </p>
      </div>
    </AppLayout>
  );
}
