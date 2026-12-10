import { ChevronDown, MapPin } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { COUNTRIES, toggleCountry, whereLabel, type CountryCode } from "@/lib/jobCountry";
import { cn } from "@/lib/utils";

/** One "Where: Sweden + 3" button instead of a row of country chips. */
export function WhereMenu({ selected, onChange }: { selected: CountryCode[]; onChange: (next: CountryCode[]) => void }) {
  const label = `Where: ${whereLabel(selected)}`;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-10 gap-2 text-muted-foreground hover:text-foreground" aria-label={label}>
          <MapPin className="h-4 w-4" />
          <span className="text-foreground">{label}</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-1">
        <div role="group" aria-label="Countries" className="flex flex-col">
          {COUNTRIES.map((country) => {
            const active = selected.includes(country.code);
            return (
              <button
                key={country.code}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  const next = toggleCountry(selected, country.code);
                  if (next !== selected) onChange(next);
                }}
                className={cn(
                  "flex h-8 items-center justify-between rounded-sm px-2 text-left text-meta transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "font-medium text-foreground" : "text-muted-foreground",
                )}
              >
                {country.label}
                <span aria-hidden className={cn("text-primary", active ? "visible" : "invisible")}>
                  ✓
                </span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
