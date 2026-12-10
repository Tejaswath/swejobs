/**
 * One definition of the job count, used by the landing page and Explore:
 * "roles you can apply to" = active target roles that aren't noise and don't require Swedish,
 * citizenship or security clearance; "scanned" = every active ad collected.
 */
export type RoleCounts = { eligible: number; scanned: number };

const format = (value: number) => value.toLocaleString("en-US");
const roles = (value: number) => (value === 1 ? "role" : "roles");

export function landingCountLabel(counts: RoleCounts | undefined): string {
  if (!counts || counts.eligible <= 0) return "Open roles";
  return `${format(counts.eligible)} ${roles(counts.eligible)} you can apply to · from ${format(counts.scanned)} scanned`;
}

export function exploreCountLabel(shown: number, eligible: number | undefined): string {
  if (eligible === undefined || eligible <= 0 || shown > eligible) return `${format(shown)} ${roles(shown)}`;
  if (shown === eligible) return `${format(shown)} ${roles(shown)} you can apply to`;
  return `${format(shown)} of ${format(eligible)} roles you can apply to`;
}
