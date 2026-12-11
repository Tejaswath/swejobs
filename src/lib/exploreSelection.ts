/**
 * Which role Explore shows. A role in the list stays open. A role a link asked for (Today, the landing page,
 * a refresh) stays open even when the filters hide it, until you change the search. Otherwise: the first
 * role on a wide screen, where the list and a role sit side by side, and none on a phone or when nothing matches.
 */
export function resolveSelection({
  selectedId,
  pinnedId,
  listIds,
  wide,
}: {
  selectedId: number | null;
  pinnedId: number | null;
  listIds: readonly number[];
  wide: boolean;
}): number | null {
  if (selectedId !== null && (selectedId === pinnedId || listIds.includes(selectedId))) return selectedId;
  return wide && listIds.length > 0 ? listIds[0] : null;
}

const INTERACTIVE = "input, textarea, select, button, a[href], [contenteditable=''], [contenteditable='true'], [role='switch'], [role='checkbox'], [role='menuitem'], [role='option'], [role='tab'], [role='slider'], [role='combobox']";

/**
 * Whether Explore's list keys (j/k, arrows, Enter, Escape) should leave this key press alone: fields, buttons,
 * links, switches and anything inside a menu or dialog handle their own keys. The role rows themselves are
 * buttons, but inside the list the keys move between roles.
 */
export function leaveKeyToElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest("[data-job-item]")) return false;
  if (target.closest("[role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox']")) return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return target.matches(INTERACTIVE);
}
