/**
 * "More like this": what kind of roles the owner wants, learned in the browser from likes, applications
 * and hides. Roles are grouped by kind (read from the title) and by employer. Every signal fades with a
 * 30-day half-life, so the profile follows what the owner is after now. Nothing here leaves the browser.
 */

export type RoleKind =
  | "solutions"
  | "forward_deployed"
  | "ai"
  | "product"
  | "data"
  | "devops"
  | "security"
  | "embedded"
  | "qa"
  | "mobile"
  | "frontend"
  | "backend"
  | "fullstack"
  | "support"
  | "sales"
  | "software";

// Order matters only for readability; every rule that matches adds its kind.
const KIND_RULES: Array<[RoleKind, RegExp]> = [
  ["forward_deployed", /forward[\s-]?deployed/i],
  [
    "solutions",
    /\bsolutions?\s+(engineer|architect|consultant|developer|specialist|analyst)|\bcustomer\s+(success\s+)?engineer|\bimplementation\s+(engineer|consultant|specialist)|\b(integration|deployment|onboarding)\s+engineer|\btechnical\s+consultant|lösningsarkitekt/i,
  ],
  ["ai", /\b(ai|ml|llm|genai|nlp|machine\s+learning|deep\s+learning|computer\s+vision|data\s+scientist|applied\s+scientist)\b/i],
  ["product", /\b(product\s+(manager|owner|analyst|lead)|associate\s+product|apm)\b|produktägare|produktchef/i],
  ["data", /\b(data\s+(engineer|analyst|platform|warehouse)|analytics\s+engineer|bi\s+(developer|analyst)|etl)\b|dataingenjör|dataanalytiker/i],
  ["devops", /\b(devops|sre|site\s+reliability|platform\s+engineer|cloud\s+(engineer|architect)|infrastructure|kubernetes)\b|drifttekniker/i],
  ["security", /\b(security|cyber|pentest(er)?|soc\s+analyst|appsec)\b|säkerhet/i],
  ["embedded", /\b(embedded|firmware|fpga|asic|rtl|hardware|gpu|chip|silicon|layer\s*1)\b|inbyggda?/i],
  ["qa", /\b(qa|tester|testing|test\s+(engineer|automation|lead|developer)|quality\s+assurance|sdet|verification\s+engineer)\b|testare|testledare/i],
  ["mobile", /\b(ios|android|mobile|react\s+native|flutter)\b/i],
  ["frontend", /\b(front[\s-]?end|ui\s+(developer|engineer)|web\s+developer)\b/i],
  ["backend", /\b(back[\s-]?end|api\s+(developer|engineer))\b/i],
  ["fullstack", /\b(full[\s-]?stack|product\s+engineer)\b/i],
  ["support", /\b(support\s+(engineer|specialist|technician)|technical\s+support|it[\s-]support|help\s?desk|service\s?desk)\b|supporttekniker/i],
  ["sales", /\b(sales|account\s+executive|business\s+development|sdr|bdr|pre-?sales)\b|säljare/i],
];
const SOFTWARE = /\b(developer|engineer|programmer|software|devs?)\b|utvecklare|programmerare|ingenjör/i;

/** Kinds of role a title describes. A title with no specific kind but a developer word is "software". */
export function roleKinds(title: string | null | undefined): RoleKind[] {
  const text = (title ?? "").trim();
  if (!text) return [];
  const kinds = KIND_RULES.filter(([, rule]) => rule.test(text)).map(([kind]) => kind);
  // "Product engineer" is a builder, not product management; sales engineers are sales, not solutions.
  const cleaned = kinds.filter((kind) => !(kind === "product" && kinds.includes("fullstack") && !/product\s+(manager|owner|analyst|lead)/i.test(text)));
  if (cleaned.length) return cleaned;
  return SOFTWARE.test(text) ? ["software"] : [];
}

/** What the owner said they want before any likes (2026-12-10): solutions, AI, forward-deployed, associate product. */
export const STARTING_INTERESTS: Partial<Record<RoleKind, number>> = { solutions: 2, forward_deployed: 2, ai: 2, product: 1.5 };

const WEIGHT = { like: 3, apply: 2, hide: -2 } as const;
const EMPLOYER_WEIGHT = { like: 2, apply: 1, hide: -1 } as const;
const HALF_LIFE_DAYS = 30;
/** A role at or above this score is "your kind of role". */
export const MATCH_SCORE = 2;
/** A kind at or below this score (two recent hides) drops out of the picks. */
export const DISLIKE_SCORE = -3;
const EMPLOYER_CAP = 2;

export type TasteSignal = {
  kind: keyof typeof WEIGHT;
  title: string | null | undefined;
  employer: string | null | undefined;
  at: string | Date;
};

export type Taste = {
  kinds: Map<RoleKind, number>;
  /** Kinds that the owner's own likes and applications pushed up (not only the starting interests). */
  learned: Set<RoleKind>;
  employers: Map<string, number>;
};

export type TasteJob = {
  headline?: string | null;
  headline_en?: string | null;
  employer_name?: string | null;
  company_canonical?: string | null;
};

export type TasteMatch = { score: number; reason: "liked" | "interest" | null; disliked: boolean };

function employerKey(value: string | null | undefined): string | null {
  const key = (value ?? "").trim().toLowerCase();
  return key || null;
}

function decay(at: string | Date, now: Date): number {
  const time = new Date(at).getTime();
  if (!Number.isFinite(time)) return 0;
  const days = Math.max(0, (now.getTime() - time) / 86_400_000);
  return 0.5 ** (days / HALF_LIFE_DAYS);
}

export function buildTaste(signals: TasteSignal[], now: Date = new Date(), seeds: Partial<Record<RoleKind, number>> = STARTING_INTERESTS): Taste {
  const kinds = new Map<RoleKind, number>(Object.entries(seeds) as Array<[RoleKind, number]>);
  const learned = new Set<RoleKind>();
  const employers = new Map<string, number>();
  for (const signal of signals) {
    const fade = decay(signal.at, now);
    if (!fade) continue;
    for (const kind of roleKinds(signal.title)) {
      // Plain software roles are the baseline: hiding a few says nothing about the kind.
      if (kind === "software" && signal.kind === "hide") continue;
      const delta = WEIGHT[signal.kind] * fade;
      kinds.set(kind, (kinds.get(kind) ?? 0) + delta);
      if (delta > 0) learned.add(kind);
    }
    const employer = employerKey(signal.employer);
    if (employer) employers.set(employer, (employers.get(employer) ?? 0) + EMPLOYER_WEIGHT[signal.kind] * fade);
  }
  return { kinds, learned, employers };
}

export function tasteMatch(job: TasteJob, taste: Taste | null | undefined): TasteMatch {
  if (!taste) return { score: 0, reason: null, disliked: false };
  const kinds = new Set([...roleKinds(job.headline), ...roleKinds(job.headline_en)]);
  let kindScore = 0;
  let learned = false;
  for (const kind of kinds) {
    if (kind === "software") continue;
    const value = taste.kinds.get(kind) ?? 0;
    kindScore += value;
    if (value > 0 && taste.learned.has(kind)) learned = true;
  }
  const employerRaw = taste.employers.get(employerKey(job.company_canonical) ?? "") ?? taste.employers.get(employerKey(job.employer_name) ?? "") ?? 0;
  const employerScore = Math.max(-EMPLOYER_CAP, Math.min(EMPLOYER_CAP, employerRaw));
  if (employerScore > 0) learned = true;
  const score = kindScore + employerScore;
  const disliked = kindScore <= DISLIKE_SCORE;
  const reason = score >= MATCH_SCORE && !disliked ? (learned ? "liked" : "interest") : null;
  return { score, reason, disliked };
}

export type FeedbackRow = {
  job_id: number | null;
  signal_type: string;
  job_title?: string | null;
  employer_name?: string | null;
  created_at: string;
  /** The job, when it still exists (older events have no job_title of their own). */
  jobs?: { headline?: string | null } | Array<{ headline?: string | null }> | null;
};

export type ApplicationRow = {
  job_title?: string | null;
  company?: string | null;
  applied_at?: string | null;
  created_at?: string | null;
};

/** Likes and hides from job_feedback_events, applications from Applications (which also has ones logged elsewhere). */
export function tasteSignalsFromRows(feedback: FeedbackRow[], applications: ApplicationRow[]): { signals: TasteSignal[]; likedIds: Set<number> } {
  const signals: TasteSignal[] = [];
  const likedIds = new Set<number>();
  for (const row of feedback) {
    if (row.signal_type !== "like" && row.signal_type !== "hide") continue;
    // A role liked twice (a fast double click) counts once.
    if (row.signal_type === "like" && typeof row.job_id === "number" && likedIds.has(row.job_id)) continue;
    const embedded = Array.isArray(row.jobs) ? row.jobs[0] : row.jobs;
    signals.push({ kind: row.signal_type, title: row.job_title ?? embedded?.headline ?? null, employer: row.employer_name ?? null, at: row.created_at });
    if (row.signal_type === "like" && typeof row.job_id === "number") likedIds.add(row.job_id);
  }
  for (const row of applications) {
    const at = row.applied_at ?? row.created_at;
    if (!at) continue;
    signals.push({ kind: "apply", title: row.job_title ?? null, employer: row.company ?? null, at });
  }
  return { signals, likedIds };
}
