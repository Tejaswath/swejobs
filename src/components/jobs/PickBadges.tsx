import type { Tag } from "@/components/jobs/TagLine";
import { jobFlags } from "@/lib/jobFlags";
import type { TopPick } from "@/lib/topPick";

/** The reasons a role is a top pick, as tags: sponsorship first and the only one in colour. */
export function pickTags(pick: TopPick | null, max = 2): Tag[] {
  if (!pick) return [];
  return pick.reasons.slice(0, max).map((reason) => ({
    key: `pick:${reason.key}`,
    label: reason.label,
    tone: reason.key === "sponsor" ? "sponsor" : undefined,
  }));
}

/** "Check: may need Swedish" and friends: the pipeline isn't sure, so the tag explains itself on hover. */
export function flagTags(reasonCodes: readonly string[] | null | undefined): Tag[] {
  return jobFlags(reasonCodes).map((flag) => ({ key: flag.code, label: flag.label, tone: "check", title: flag.title }));
}
