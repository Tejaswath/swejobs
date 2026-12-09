/** Role-family tags the pipeline stores next to skills; they describe the role, not the stack. */
const ROLE_TAGS = new Set(["backend", "frontend", "security", "mobile", "fullstack", "embedded", "data", "devops", "cloud"]);

/** Technologies from a job's tags, for the stack chips in the job detail. */
export function stackFromTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const stack: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().toLowerCase();
    if (!tag || tag.includes("_") || ROLE_TAGS.has(tag) || seen.has(tag)) continue;
    seen.add(tag);
    stack.push(tag);
  }
  return stack;
}
