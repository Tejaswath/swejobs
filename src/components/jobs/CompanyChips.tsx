import { SECTORS, type CompanyScope, type Sector } from "@/lib/targetCompanies";
import { cn } from "@/lib/utils";

const chip = (active: boolean) =>
  cn(
    "h-7 rounded-full border px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    active
      ? "border-foreground/20 bg-secondary font-medium text-foreground"
      : "border-border text-muted-foreground hover:bg-accent/70 hover:text-foreground",
  );

/** Only the companies on your list. */
export function MyCompaniesToggle({ scope, onChange }: { scope: CompanyScope; onChange: (next: CompanyScope) => void }) {
  return (
    <button type="button" aria-pressed={scope.mine} onClick={() => onChange({ ...scope, mine: !scope.mine })} className={chip(scope.mine)}>
      My companies
    </button>
  );
}

/** Topic chips (Health, Climate, …): companies working on that topic. Picking one implies My companies. */
export function TopicChips({ scope, onChange }: { scope: CompanyScope; onChange: (next: CompanyScope) => void }) {
  const toggleSector = (sector: Sector) => {
    const sectors = scope.sectors.includes(sector)
      ? scope.sectors.filter((value) => value !== sector)
      : SECTORS.map((item) => item.key).filter((key) => key === sector || scope.sectors.includes(key));
    onChange({ ...scope, sectors });
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Topics">
      {SECTORS.map((sector) => {
        const active = scope.sectors.includes(sector.key);
        return (
          <button key={sector.key} type="button" aria-pressed={active} onClick={() => toggleSector(sector.key)} className={chip(active)}>
            {sector.label}
          </button>
        );
      })}
    </div>
  );
}
