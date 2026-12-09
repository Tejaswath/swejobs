import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { JobDescriptionPanel } from "@/components/jobs/JobDescriptionPanel";
import { translateText, translatorAvailability, type TranslatorAvailability } from "@/lib/browserTranslate";
import { cn } from "@/lib/utils";

const TRANSLATABLE = new Set(["sv", "mixed"]);
const LANG_KEY = "swejobs.descriptionLang";

function readPreference(): "sv" | "en" {
  try {
    return localStorage.getItem(LANG_KEY) === "sv" ? "sv" : "en";
  } catch {
    return "en";
  }
}

function writePreference(value: "sv" | "en") {
  try {
    localStorage.setItem(LANG_KEY, value);
  } catch {
    // Private mode: the toggle still works for this page.
  }
}

/** Job description with an English translation for Swedish ads (stored, or made in the browser on click). */
export function TranslatableDescription({
  description,
  descriptionEn,
  lang,
}: {
  description: string | null | undefined;
  descriptionEn: string | null | undefined;
  lang: string | null | undefined;
}) {
  const stored = lang === "sv" && descriptionEn ? descriptionEn : null;
  const [availability, setAvailability] = useState<TranslatorAvailability | null>(null);
  const [translated, setTranslated] = useState<string | null>(stored);
  const [showOriginal, setShowOriginal] = useState(() => readPreference() === "sv");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const canTranslate = !!description && TRANSLATABLE.has(lang ?? "");

  useEffect(() => {
    setTranslated(stored);
    setShowOriginal(readPreference() === "sv");
    setFailed(false);
    setProgress(null);
  }, [description, stored]);

  useEffect(() => {
    if (!canTranslate || stored) return;
    let cancelled = false;
    void translatorAvailability("sv", "en").then((result) => {
      if (!cancelled) setAvailability(result);
    });
    return () => {
      cancelled = true;
    };
  }, [canTranslate, stored]);

  const translate = async () => {
    if (!description) return;
    setBusy(true);
    setFailed(false);
    try {
      setTranslated(await translateText(description, "sv", "en", setProgress));
      setShowOriginal(false);
      writePreference("en");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const showing = translated && !showOriginal ? translated : description;
  const canShowEnglish = !!translated || (canTranslate && !!availability && availability !== "unavailable");
  const englishActive = !!translated && !showOriginal;

  const chooseSwedish = () => {
    setShowOriginal(true);
    writePreference("sv");
  };
  const chooseEnglish = () => {
    if (translated) {
      setShowOriginal(false);
      writePreference("en");
    } else {
      void translate();
    }
  };

  return (
    <div className="space-y-4">
      {canTranslate && canShowEnglish ? (
        <div role="group" aria-label="Reading language" className="inline-flex h-7 items-center rounded-md border border-border p-0.5 text-xs">
          <button
            type="button"
            aria-pressed={!englishActive}
            onClick={chooseSwedish}
            className={cn("h-full rounded-[4px] px-2.5 font-medium", !englishActive ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            Svenska
          </button>
          <button
            type="button"
            aria-pressed={englishActive}
            onClick={chooseEnglish}
            disabled={busy}
            className={cn("inline-flex h-full items-center gap-1 rounded-[4px] px-2.5 font-medium", englishActive ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
            {busy && progress !== null && progress < 1 ? `English ${Math.round(progress * 100)}%` : "English"}
          </button>
        </div>
      ) : canTranslate && availability === "unavailable" ? (
        <p className="text-meta text-muted-foreground">Swedish ad. To read it in English: right-click → Translate to English.</p>
      ) : null}
      {failed ? <p className="text-meta text-destructive">Couldn't translate here. Right-click → Translate to English instead.</p> : null}
      <JobDescriptionPanel description={showing} />
    </div>
  );
}
