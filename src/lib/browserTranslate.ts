/**
 * Chrome's built-in, on-device Translator API (Chrome 138+ on desktop): free, no key, nothing leaves the computer.
 * https://developer.chrome.com/docs/ai/translator-api
 */

export type TranslatorAvailability = "available" | "downloadable" | "downloading" | "unavailable";

type BuiltInTranslator = { translate: (text: string) => Promise<string> };
type TranslatorGlobal = {
  availability: (options: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
  create: (options: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (monitor: EventTarget) => void;
  }) => Promise<BuiltInTranslator>;
};

const cache = new Map<string, Promise<BuiltInTranslator>>();

function api(): TranslatorGlobal | null {
  const candidate = (globalThis as { Translator?: TranslatorGlobal }).Translator;
  return candidate && typeof candidate.create === "function" ? candidate : null;
}

export async function translatorAvailability(source: string, target: string): Promise<TranslatorAvailability> {
  const translator = api();
  if (!translator) return "unavailable";
  try {
    const result = await translator.availability({ sourceLanguage: source, targetLanguage: target });
    return result === "available" || result === "downloadable" || result === "downloading" ? result : "unavailable";
  } catch {
    return "unavailable";
  }
}

function getTranslator(source: string, target: string, onProgress?: (fraction: number) => void): Promise<BuiltInTranslator> {
  const key = `${source}>${target}`;
  let pending = cache.get(key);
  if (!pending) {
    const translator = api();
    if (!translator) return Promise.reject(new Error("This browser has no built-in translator"));
    pending = translator.create({
      sourceLanguage: source,
      targetLanguage: target,
      monitor: (monitor) =>
        monitor.addEventListener("downloadprogress", (event) => onProgress?.((event as ProgressEvent).loaded)),
    });
    pending.catch(() => cache.delete(key));
    cache.set(key, pending);
  }
  return pending;
}

/** Translates line by line so paragraphs, bullets and blank lines stay where they were. */
export async function translateText(
  text: string,
  source: string,
  target: string,
  onProgress?: (fraction: number) => void,
): Promise<string> {
  const translator = await getTranslator(source, target, onProgress);
  const lines = text.split("\n");
  const out: string[] = [];
  for (const line of lines) {
    out.push(line.trim() ? await translator.translate(line) : line);
  }
  return out.join("\n");
}

export function resetTranslatorCache(): void {
  cache.clear();
}
