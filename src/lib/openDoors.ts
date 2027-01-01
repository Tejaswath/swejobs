/**
 * Employers who advertised junior software roles in English during the last year, ad open or not.
 * In 2026 only about 20 such ads a month appeared in all of Sweden, so writing to the people who place them beats
 * waiting for the next one. The list comes from scripts/refresh_open_doors.py.
 */
import { runAtsScan } from "@/lib/ats";
import { companySearchName, CONNECT_NOTE_LIMIT } from "@/lib/reachHuman";

export type OpenDoor = {
  name: string;
  /** Junior roles in English during the period. */
  roles: number;
  /** YYYY-MM-DD of the newest one. */
  last: string;
  titles: string[];
  cities: string[];
  skills: string[];
  agency: boolean;
};
export type OpenDoorData = { from: string; to: string; adsRead: number; earlyAds: number; employers: OpenDoor[] };
export type DoorState = "new" | "applied" | "contacted";
export type DoorRow = { door: OpenDoor; key: string; matched: string[]; state: DoorState };

/** Messages a week worth aiming for. */
export const WEEKLY_MESSAGES = 5;

/** The list is about 40 KB, so only the pages that show it load it. */
export async function loadOpenDoors(): Promise<OpenDoorData> {
  return (await import("@/data/openDoors.json")).default as OpenDoorData;
}

export function doorKey(name: string): string {
  return name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** "ARM SWEDEN AB" → "Arm". Short all-caps names (ABB, CERN) stay as they are. */
export function doorName(door: OpenDoor): string {
  const name = companySearchName(door.name);
  return name.length > 5 && name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase()) : name;
}

const nameKey = (name: string) => doorKey(companySearchName(name));

export function rankDoors(
  doors: readonly OpenDoor[],
  input: { resumeText: string | null | undefined; contacted: readonly string[]; applied: readonly string[]; now: Date },
): DoorRow[] {
  const contacted = new Set(input.contacted.map(nameKey));
  const applied = new Set(input.applied.map(nameKey));
  const order: Record<DoorState, number> = { new: 0, applied: 1, contacted: 2 };
  return doors
    .map((door) => {
      const key = nameKey(door.name);
      const matched = input.resumeText ? runAtsScan({ resumeText: input.resumeText, targetKeywords: door.skills }).matchedKeywords : [];
      const days = (input.now.getTime() - Date.parse(door.last)) / 86_400_000;
      const score = Math.min(matched.length, 4) * 2 + Math.min(door.roles, 3) + (days <= 90 ? 4 : days <= 180 ? 2 : 0);
      const state: DoorState = contacted.has(key) ? "contacted" : applied.has(key) ? "applied" : "new";
      return { row: { door, key: doorKey(door.name), matched, state }, score };
    })
    .sort(
      (a, b) =>
        order[a.row.state] - order[b.row.state] ||
        Number(a.row.door.agency) - Number(b.row.door.agency) ||
        b.score - a.score ||
        a.row.door.name.localeCompare(b.row.door.name),
    )
    .map(({ row }) => row);
}

/** "August", or "January 2026" once "in January" could be read as the coming one. */
export function doorMonth(last: string, now: Date): string {
  const date = new Date(`${last}T12:00:00`);
  const months = (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth();
  return date.toLocaleDateString("en-GB", months >= 10 ? { month: "long", year: "numeric" } : { month: "long" });
}

/** The role itself, as you'd say it in a message: no client name, place or reference number. */
export function roleTitle(title: string): string {
  const short = title
    .replace(/^(?:we(?:'|’)re|we are) looking for (?:an? )?/i, "")
    .split(/\s+[-–—|/]+\s+|\s*[,(!:]|\s+(?:to|at|in|for|till)\s+/i)[0]
    .trim();
  return short.length >= 6 ? short : title.trim();
}

const SOFTWARE = /software|developer|data|\bai\b|\bml\b|machine learning|backend|frontend|full.?stack|python/i;
const NOT_SOFTWARE = /hardware|\btest\w*|verification|\bqa\b|intern(?:ship)?|trainee|summer/i;

/** The role worth naming: a software one if they advertised any, else the newest. */
export function mainTitle(door: OpenDoor): string {
  const title = door.titles.find((value) => SOFTWARE.test(value) && !NOT_SOFTWARE.test(value)) ?? door.titles[0] ?? "junior developer";
  return roleTitle(title);
}

const clip = (value: string, max: number) => (value.length <= max ? value : `${value.slice(0, max - 1).trimEnd()}…`);

export function buildDoorMessages(input: {
  door: OpenDoor;
  firstName: string;
  ownerName: string;
  headline: string;
  link: string;
  now: Date;
}): { connectNote: string; linkedinMessage: string } {
  const first = input.firstName.trim().split(/\s+/)[0] ?? "";
  const hi = first ? `Hi ${clip(first, 30)},` : "Hi,";
  const title = clip(mainTitle(input.door), 70);
  const role = `${/^[aeiou]/i.test(title) ? "an" : "a"} ${title}`;
  const month = doorMonth(input.door.last, input.now);
  const headline = input.headline.trim();
  const me = headline ? `I'm ${/^[aeiou]/i.test(headline) ? "an" : "a"} ${clip(headline, 60)}` : "I'm a software engineer early in my career";

  const connectNote = clip(
    `${hi} in ${month} you advertised for ${role} at ${clip(doorName(input.door), 40)}. ${me}, and I'd like to hear if you plan to take on someone junior again. Could we connect?`,
    CONNECT_NOTE_LIMIT,
  );
  const linkedinMessage = [
    hi,
    "",
    `In ${month} you advertised for ${role}. ${me}, and I'd like to be considered when you next take on someone junior.`,
    "",
    `${input.link.trim() ? `You can see my work here: ${input.link.trim()}. ` : ""}Would you be open to a 15-minute call, or could you point me to the right person?`,
    "",
    "Thanks,",
    input.ownerName.trim(),
  ]
    .join("\n")
    .trim();
  return { connectNote, linkedinMessage };
}

/** Messages sent since Monday, local time. */
export function messagesThisWeek(sentAt: readonly string[], now: Date): number {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return sentAt.filter((value) => Date.parse(value) >= monday.getTime()).length;
}
