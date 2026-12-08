/** Outreach without sending: draft from a template, copy or open in your own mail app, log it, follow up. */

export type TemplateVars = { first_name?: string; company?: string; role?: string };

/** Fills {first_name}, {company} and {role}. A placeholder whose value is empty stays visible so it gets noticed. */
export function fillTemplate(text: string, vars: TemplateVars): string {
  return text.replace(/\{(first_name|company|role)\}/g, (match, key: keyof TemplateVars) => {
    const value = vars[key]?.trim();
    return value ? value : match;
  });
}

export function addWorkingDays(date: Date, days: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  let remaining = days;
  while (remaining > 0) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay();
    if (day !== 0 && day !== 6) remaining -= 1;
  }
  return result;
}

export function mailtoHref(email: string, subject: string, body: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? "";
}

/** True when Supabase says the table isn't there yet (migration not applied). */
export function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "PGRST205" || error.code === "42P01") return true;
  return /does not exist|could not find the table/i.test(error.message ?? "");
}

export function toLocalIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
