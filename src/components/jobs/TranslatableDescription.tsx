import { Languages, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { JobDescriptionPanel } from "@/components/jobs/JobDescriptionPanel";
import { Button } from "@/components/ui/button";
import { translateText, translatorAvailability, type TranslatorAvailability } from "@/lib/browserTranslate";

const TRANSLATABLE = new Set(["sv", "mixed"]);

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
  const [showOriginal, setShowOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const canTranslate = !!description && TRANSLATABLE.has(lang ?? "");

  useEffect(() => {
    setTranslated(stored);
    setShowOriginal(false);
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
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const showing = translated && !showOriginal ? translated : description;

  return (
    <div className="space-y-3">
      {translated ? (
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 text-xs" onClick={() => setShowOriginal((value) => !value)}>
          <Languages className="h-3.5 w-3.5" />
          {showOriginal ? "Show English" : "Show original"}
        </Button>
      ) : canTranslate && availability && availability !== "unavailable" ? (
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 text-xs" onClick={translate} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Languages className="h-3.5 w-3.5" />}
          {busy
            ? progress !== null && progress < 1
              ? `Getting translator ${Math.round(progress * 100)}%`
              : "Translating…"
            : "Translate to English"}
        </Button>
      ) : canTranslate && availability === "unavailable" ? (
        <p className="text-xs text-muted-foreground">Swedish ad. To read it in English: right-click → Translate to English.</p>
      ) : null}
      {failed ? <p className="text-xs text-destructive">Couldn't translate here. Right-click → Translate to English instead.</p> : null}
      <JobDescriptionPanel description={showing} />
    </div>
  );
}
