import { COUNTRIES, toggleCountry, type CountryCode } from "@/lib/jobCountry";
import { cn } from "@/lib/utils";

/** Country filter for Explore: Sweden first, Abroad off by default. */
export function CountryChips({ selected, onChange }: { selected: CountryCode[]; onChange: (next: CountryCode[]) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Countries">
      {COUNTRIES.map((country) => {
        const active = selected.includes(country.code);
        return (
          <button
            key={country.code}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(toggleCountry(selected, country.code))}
            className={cn(
              "h-7 rounded-full border px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "border-foreground/20 bg-secondary font-medium text-foreground"
                : "border-border text-muted-foreground hover:bg-accent/70 hover:text-foreground",
            )}
          >
            {country.label}
          </button>
        );
      })}
    </div>
  );
}
