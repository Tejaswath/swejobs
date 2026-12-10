import { useState } from "react";

import { companyLogoDomain, companyLogoUrl } from "@/lib/companyLogo";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: "h-7 w-7",
  md: "h-9 w-9",
  lg: "h-12 w-12",
} as const;

type Props = {
  name: string;
  /** The ad's link: used for the logo when the company isn't in the domain list and the ad is on its own site. */
  sourceUrl?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
  /** Lists keep an empty slot so rows line up; headers can take no space at all. */
  whenMissing?: "space" | "none";
};

/** The company's real logo, or nothing: never a letter tile (UX overhaul, Dec 2026). */
export function CompanyAvatar({ name, sourceUrl, size = "md", className, whenMissing = "space" }: Props) {
  const domain = companyLogoDomain({ name, sourceUrl });
  return <Logo key={domain ?? "none"} domain={domain} size={size} className={className} whenMissing={whenMissing} />;
}

function Logo({ domain, size, className, whenMissing }: { domain: string | null; size: keyof typeof SIZES; className?: string; whenMissing: "space" | "none" }) {
  const [missing, setMissing] = useState(false);
  if (!domain || missing) {
    return whenMissing === "none" ? null : <span aria-hidden className={cn("shrink-0", SIZES[size], className)} />;
  }
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-md dark:bg-[#F2EFE9] dark:p-[3px]", SIZES[size], className)}>
      <img
        data-testid="company-logo"
        src={companyLogoUrl(domain)}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="h-full w-full object-contain"
        // Google sends a 16px globe when a site has no icon: that counts as no logo.
        onLoad={(event) => {
          if (event.currentTarget.naturalWidth > 0 && event.currentTarget.naturalWidth <= 16) setMissing(true);
        }}
        onError={() => setMissing(true)}
      />
    </span>
  );
}
