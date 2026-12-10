/** Roles the pipeline keeps but isn't sure you can apply to. Shown as a "Check" tag; never featured. */
export const FLAGGED_CODES = ["lang:sv", "check:clearance"] as const;

export type JobFlag = { code: (typeof FLAGGED_CODES)[number]; label: string; title: string };

const FLAGS: Record<(typeof FLAGGED_CODES)[number], Omit<JobFlag, "code">> = {
  "lang:sv": {
    label: "Check: may need Swedish",
    title: "The ad is written in Swedish. It doesn't say Swedish is required, but it may be.",
  },
  "check:clearance": {
    label: "Check: may need clearance",
    title: "Defence employer or defence work. Roles like this often need security clearance or citizenship.",
  },
};

type Codes = readonly string[] | null | undefined;

export function jobFlags(reasonCodes: Codes): JobFlag[] {
  const codes = new Set(reasonCodes ?? []);
  return FLAGGED_CODES.filter((code) => codes.has(code)).map((code) => ({ code, ...FLAGS[code] }));
}

export function isFlagged(reasonCodes: Codes): boolean {
  return jobFlags(reasonCodes).length > 0;
}

export function roleKindLabel(reasonCodes: Codes): string | null {
  const codes = reasonCodes ?? [];
  if (codes.includes("kind:solutions")) return "Solutions role";
  if (codes.includes("kind:product")) return "Product role";
  return null;
}
