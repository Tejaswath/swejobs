/** Initials and a stable hue for company avatars (no logos are fetched). */
const LEGAL_SUFFIXES = new Set(["ab", "aktiebolag", "publ", "(publ)", "sverige", "sweden", "group", "inc", "ltd", "as", "oy"]);

export function companyInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => word && !LEGAL_SUFFIXES.has(word.toLowerCase()));
  if (words.length === 0) return "?";
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

export function avatarHue(name: string): number {
  let hash = 0;
  for (const char of name.trim().toLowerCase()) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  // Golden-angle spread so similar names still land far apart.
  return Math.round((hash * 137.508) % 360);
}
