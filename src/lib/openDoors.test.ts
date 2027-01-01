import { describe, expect, it } from "vitest";

import { buildDoorMessages, doorKey, messagesThisWeek, rankDoors, roleTitle, type OpenDoor } from "@/lib/openDoors";
import { CONNECT_NOTE_LIMIT } from "@/lib/reachHuman";

const now = new Date("2027-01-01T12:00:00");
const door = (over: Partial<OpenDoor>): OpenDoor => ({
  name: "Acme AB", roles: 1, last: "2026-08-10", titles: ["Junior Data Scientist"], cities: ["Stockholm"], skills: ["python"], agency: false, ...over,
});
const people = { now, resumeText: "Python, SQL, React.", contacted: [] as string[], applied: [] as string[] };

describe("rankDoors", () => {
  it("puts employers whose stack is on the CV first, and agencies last", () => {
    const rows = rankDoors(
      [door({ name: "Agency AB", agency: true, roles: 9 }), door({ name: "Java AB", skills: ["java"] }), door({ name: "Python AB", skills: ["python", "sql"] })],
      people,
    );
    expect(rows.map((row) => row.door.name)).toEqual(["Python AB", "Java AB", "Agency AB"]);
    expect(rows[0].matched).toEqual(["python", "sql"]);
  });

  it("moves employers you already wrote or applied to down, and says so", () => {
    const rows = rankDoors([door({ name: "Arm Sweden AB", roles: 9 }), door({ name: "Beta AB" }), door({ name: "Ericsson AB" })], {
      ...people, contacted: ["arm"], applied: ["Ericsson"],
    });
    expect(rows.map((row) => [row.door.name, row.state])).toEqual([["Beta AB", "new"], ["Ericsson AB", "applied"], ["Arm Sweden AB", "contacted"]]);
  });

  it("matches whole names, so Arm is not Pharma", () => {
    expect(rankDoors([door({ name: "Pharma Tech AB" })], { ...people, contacted: ["Arm"] })[0].state).toBe("new");
  });
});

describe("buildDoorMessages", () => {
  const base = { door: door({}), firstName: "", ownerName: "Sam Lee", headline: "", link: "", now };

  it("names the role they advertised and when", () => {
    const { linkedinMessage } = buildDoorMessages({ ...base, firstName: "Anna Berg", link: "https://sam.dev" });
    expect(linkedinMessage).toContain("Hi Anna,");
    expect(linkedinMessage).toContain("In August you advertised for a Junior Data Scientist");
    expect(linkedinMessage).toContain("https://sam.dev");
    expect(linkedinMessage.endsWith("Sam Lee")).toBe(true);
  });

  it("adds the year when it wasn't in the last 12 months' natural reading, and uses 'an' before a vowel", () => {
    const { connectNote } = buildDoorMessages({ ...base, door: door({ last: "2026-01-10", titles: ["AI Engineer"] }) });
    expect(connectNote).toContain("in January 2026 you advertised for an AI Engineer");
  });

  it("mentions their software role rather than a hardware or test one", () => {
    const arm = door({ titles: ["Graduate GPU Hardware Verification Engineer", "Graduate ML Software Engineer"] });
    expect(buildDoorMessages({ ...base, door: arm }).linkedinMessage).toContain("advertised for a Graduate ML Software Engineer");
  });

  it("keeps the connection note within LinkedIn's limit", () => {
    const long = door({ name: "A very long company name that goes on and on AB", titles: ["Junior Software Engineer ".repeat(12)] });
    expect(buildDoorMessages({ ...base, door: long, firstName: "Bartholomew" }).connectNote.length).toBeLessThanOrEqual(CONNECT_NOTE_LIMIT);
  });

  it("leaves out the link line without a link", () => {
    expect(buildDoorMessages(base).linkedinMessage).not.toContain("my work");
  });
});

describe("roleTitle", () => {
  it.each([
    ["AI Engineer - ADAS AI Agents", "AI Engineer"],
    ["Junior Test Engineer – Shape the Future of Batteries", "Junior Test Engineer"],
    ["Software Developer to Antaros Medical", "Software Developer"],
    ["We're looking for a Junior Backend Developer to our client!", "Junior Backend Developer"],
    ["Software Engineer Frontend Development - 20739", "Software Engineer Frontend Development"],
    ["Software Engineer (Python)", "Software Engineer"],
    ["Junior Quant Developer at Kidbrooke // Stockholm", "Junior Quant Developer"],
    ["Software engineer with AI experience", "Software engineer with AI experience"],
    ["Software Test Engineer, Lund", "Software Test Engineer"],
  ])("%s", (title, short) => expect(roleTitle(title)).toBe(short));
});

describe("messagesThisWeek", () => {
  it("counts from Monday", () => {
    // 1 Jan 2027 is a Friday; Monday was 28 December.
    expect(messagesThisWeek(["2026-12-28T08:00:00", "2026-12-31T08:00:00", "2026-12-27T20:00:00"], now)).toBe(2);
  });
});

it("doorKey is safe in an address", () => {
  expect(doorKey("Försäkrings & Co AB (publ)")).toMatch(/^[a-z0-9-]+$/);
});
