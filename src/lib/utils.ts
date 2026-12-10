import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Our type scale (tailwind.config.ts fontSize). Without this, tailwind-merge reads "text-micro"
// as a colour and drops it whenever a text colour follows, so badges fell back to 16px.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["2xs", "display", "title", "heading", "body", "prose", "row", "meta", "micro"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
