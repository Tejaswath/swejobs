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
          <span className="ml-2 inline-flex items-center gap-1 text-meta text-muted-foreground">
            {portal.note ? <span>{portal.note}</span> : null}
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 transition-colors group-hover:text-foreground" aria-hidden />
          </span>
        </span>
        {portal.inSweJobs ? <span className="shrink-0 text-micro text-muted-foreground">In SweJobs</span> : null}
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

        <nav aria-label="Search every company jobs board" className="mt-5">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Search className="h-4 w-4 text-muted-foreground" aria-hidden />
            Search every company jobs board at once
          </p>
          <p className="mt-0.5 text-meta text-muted-foreground">Junior roles posted this week on Greenhouse, Lever, Ashby and more.</p>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {ATS_SEARCHES.map((search) => (
              <li key={search.label}>
                <a
                  href={search.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {search.label}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </nav>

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
