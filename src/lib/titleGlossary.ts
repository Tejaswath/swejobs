/**
 * A small Swedish → English glossary for job titles: free, offline and
 * deterministic. It runs only when the pipeline has no real translation
 * (`headline_en`), and only when the title contains a recognised role word.
 * Otherwise the original title stays, so "Kock till restaurang" never turns
 * into a half-translated "Kock at restaurang".
 */

const ROLE_WORDS: Record<string, string> = {
  utvecklare: "developer",
  systemutvecklare: "systems developer",
  mjukvaruutvecklare: "software developer",
  programutvecklare: "software developer",
  webbutvecklare: "web developer",
  backendutvecklare: "backend developer",
  frontendutvecklare: "frontend developer",
  fullstackutvecklare: "full-stack developer",
  apputvecklare: "app developer",
  javautvecklare: "Java developer",
  programmerare: "programmer",
  mjukvaruingenjör: "software engineer",
  systemingenjör: "systems engineer",
  utvecklingsingenjör: "development engineer",
  testingenjör: "test engineer",
  ingenjör: "engineer",
  testare: "tester",
  testledare: "test lead",
  tekniker: "technician",
  arkitekt: "architect",
  systemarkitekt: "systems architect",
  lösningsarkitekt: "solutions architect",
  konsult: "consultant",
  praktikant: "intern",
  examensarbete: "thesis project",
  examensarbetare: "thesis student",
  sommarjobb: "summer job",
  nyexaminerad: "recent graduate",
  nyutexaminerad: "recent graduate",
  dataingenjör: "data engineer",
  drifttekniker: "operations technician",
  supporttekniker: "support technician",
  testutvecklare: "test developer",
  elektronikutvecklare: "electronics developer",
  plattformsutvecklare: "platform developer",
  verksamhetsutvecklare: "business developer",
  verksamhetsarkitekt: "enterprise architect",
  projektledare: "project manager",
};

const FUNCTION_WORDS: Record<string, string> = {
  inom: "in",
  till: "at",
  och: "and",
  för: "for",
  med: "with",
  på: "at",
  i: "in",
  sökes: "wanted",
  bli: "become",
  vår: "our",
  vårt: "our",
  nästa: "next",
  erfaren: "experienced",
  inbyggda: "embedded",
  inbyggd: "embedded",
  seniora: "senior",
};

/** Lowercase words that are already fine in an English title. */
const ENGLISH_OK = new Set(["fullstack", "frontend", "backend", "embedded", "devops", "cloud", "data", "senior", "junior", "team", "remote"]);

const LEADING = /^[("'“‘[]+/;
const TRAILING = /[)"'”’\],.:;!?]+$/;

function matchCase(original: string, english: string): string {
  const first = original.charAt(0);
  const isUpper = first !== first.toLowerCase();
  // Keep proper nouns inside the translation ("Java developer") as written.
  if (english.charAt(0) !== english.charAt(0).toLowerCase()) return english;
  return isUpper ? english.charAt(0).toUpperCase() + english.slice(1) : english;
}

type Translated = { text: string; role: boolean };

function translateCore(core: string): Translated | null {
  if (core.includes("/")) {
    const parts = core.split("/").map((part) => ({ part, translated: translateWord(part) }));
    if (!parts.some((item) => item.translated?.role)) return null;
    return { text: parts.map((item) => item.translated?.text ?? item.part).join("/"), role: true };
  }
  return translateWord(core);
}

function translateWord(core: string): Translated | null {
  const lower = core.toLocaleLowerCase("sv");
  if (ROLE_WORDS[lower]) return { text: matchCase(core, ROLE_WORDS[lower]), role: true };
  if (FUNCTION_WORDS[lower]) return { text: matchCase(core, FUNCTION_WORDS[lower]), role: false };
  // "C/C++-utvecklare", ".NET-utvecklare", "IT-tekniker": a prefix plus a role word.
  const dash = core.lastIndexOf("-");
  if (dash > 0) {
    const suffix = core.slice(dash + 1).toLocaleLowerCase("sv");
    if (ROLE_WORDS[suffix]) return { text: `${core.slice(0, dash)} ${ROLE_WORDS[suffix]}`, role: true };
  }
  return null;
}

function isSwedishProseWord(core: string): boolean {
  return /^[a-zåäöé][a-zåäöé-]{2,}$/.test(core) && !ENGLISH_OK.has(core);
}

/** English rendering of a Swedish title, or null when the glossary can't honestly help. */
export function glossTitle(title: string): string | null {
  const tokens = title.split(/(\s+)/).map((token) => {
    if (!token.trim()) return { token, lead: "", core: "", trail: "", translated: null as Translated | null };
    const lead = token.match(LEADING)?.[0] ?? "";
    const trail = token.slice(lead.length).match(TRAILING)?.[0] ?? "";
    const core = token.slice(lead.length, token.length - trail.length);
    return { token, lead, core, trail, translated: core ? translateCore(core) : null };
  });
  if (!tokens.some((item) => item.translated?.role)) return null;

  // A title that is mostly Swedish prose ("… – bygg framtidens lösningar med oss")
  // keeps its glue words: only the role is translated, so no mixed sentences.
  const residual = tokens.filter((item) => item.core && !item.translated && isSwedishProseWord(item.core)).length;
  const roleOnly = residual >= 2;

  return tokens
    .map((item) => {
      if (!item.translated || (roleOnly && !item.translated.role)) return item.token;
      return `${item.lead}${item.translated.text}${item.trail}`;
    })
    .join("");
}
