import { runAtsScan } from "@/lib/ats";

/** Languages a job is built on. Missing all of them matters more than missing a tool. Labels are for people. */
const CORE_LANGUAGES: Record<string, string> = {
  python: "Python",
  java: "Java",
  "c#": "C#",
  "c++": "C++",
  go: "Go",
  rust: "Rust",
  kotlin: "Kotlin",
  scala: "Scala",
  swift: "Swift",
  php: "PHP",
  ruby: "Ruby",
  javascript: "JavaScript",
  typescript: "TypeScript",
};

export function languageLabel(language: string): string {
  return CORE_LANGUAGES[language] ?? language;
}

/**
 * The job's core languages, when the CV has none of them. Ads often list alternatives ("Java, Python or Go"),
 * so one match is enough to say nothing is missing.
 */
export function missingCoreLanguages(tags: readonly string[], resumeText: string | null | undefined): string[] {
  if (!resumeText?.trim()) return [];
  const wanted = tags.map((tag) => tag.trim().toLowerCase()).filter((tag) => tag in CORE_LANGUAGES);
  if (wanted.length === 0) return [];
  // TypeScript developers write JavaScript, and the other way round.
  const accepted = wanted.some((tag) => tag === "javascript" || tag === "typescript")
    ? [...wanted, "javascript", "typescript"]
    : wanted;
  return runAtsScan({ resumeText, targetKeywords: accepted }).matchedKeywords.length > 0 ? [] : wanted;
}
