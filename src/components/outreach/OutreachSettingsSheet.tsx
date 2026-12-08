import { Check, Copy, ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import scriptCode from "../../../extension/apps-script/Code.gs?raw";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import type { OutreachSettings } from "@/hooks/useOutreachGmail";
import { supabase } from "@/integrations/supabase/client";
import { createAppsScriptClient } from "@/lib/appsScript";
import { DEFAULT_TEMPLATE } from "@/lib/outreachDraft";
import { clearPendingSecret, pendingSecret } from "@/lib/outreachSecret";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {label}
    </Button>
  );
}

const PLACEHOLDERS = ["{first_name}", "{company}", "{one_liner}", "{role}"];

export function OutreachSettingsSheet({
  open,
  onOpenChange,
  userId,
  settings,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  settings: OutreachSettings | null;
  onSave: (patch: Partial<Omit<OutreachSettings, "user_id">>) => Promise<unknown>;
}) {
  const { toast } = useToast();
  const [url, setUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [cap, setCap] = useState(25);
  const [trackOpens, setTrackOpens] = useState(true);
  const [subject, setSubject] = useState(DEFAULT_TEMPLATE.subject);
  const [body, setBody] = useState(DEFAULT_TEMPLATE.body);
  const [connectedAs, setConnectedAs] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUrl(settings?.apps_script_url ?? "");
    setSecret(settings?.apps_script_secret || pendingSecret());
    setCap(settings?.daily_draft_cap ?? 25);
    setTrackOpens(settings?.track_opens ?? true);
    setConnectedAs(null);
    if (settings?.default_template_id) {
      void supabase
        .from("email_templates")
        .select("subject, body")
        .eq("id", settings.default_template_id)
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            setSubject(data.subject);
            setBody(data.body);
          }
        });
    }
  }, [open, settings]);

  const save = async () => {
    setBusy(true);
    try {
      if (url.trim()) {
        const ping = await createAppsScriptClient(url.trim(), secret).ping();
        setConnectedAs(ping.email);
      }
      let templateId = settings?.default_template_id ?? null;
      if (templateId) {
        await supabase.from("email_templates").update({ subject, body }).eq("id", templateId);
      } else {
        const { data } = await supabase
          .from("email_templates")
          .insert({ user_id: userId, name: "Startup outreach", subject, body })
          .select("id")
          .single();
        templateId = data?.id ?? null;
      }
      await onSave({
        apps_script_url: url.trim() || null,
        apps_script_secret: secret,
        daily_draft_cap: Math.min(100, Math.max(1, Math.round(cap) || 25)),
        track_opens: trackOpens,
        default_template_id: templateId,
      });
      clearPendingSecret();
      toast({ title: url.trim() ? "Gmail connected" : "Saved" });
    } catch (error) {
      toast({
        title: "Could not reach your Gmail script",
        description: error instanceof Error ? error.message : String(error),
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Outreach settings</SheetTitle>
        </SheetHeader>

        <div className="mt-6 space-y-8">
          <section className="space-y-3">
            <h3 className="text-sm font-medium">Gmail</h3>
            <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
              <li className="space-x-2">
                <CopyButton text={scriptCode} label="Copy script" />
                <Button asChild variant="ghost" size="sm">
                  <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener noreferrer">
                    New Apps Script <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              </li>
              <li>
                Script properties → <code className="text-xs">SWEJOBS_SECRET</code>
                <div className="mt-1 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 text-xs">{secret}</code>
                  <CopyButton text={secret} label="Copy" />
                </div>
              </li>
              <li>Deploy → Web app → Execute as me, access Anyone</li>
              <li>
                Run <code className="text-xs">authorizeGmail</code> once → allow (tick Select all)
              </li>
              <li>
                <Input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://script.google.com/macros/s/…/exec" aria-label="Apps Script URL" />
              </li>
            </ol>
            {connectedAs ? <p className="text-sm text-success">Connected as {connectedAs}</p> : null}
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-medium">Template</h3>
            <Input value={subject} onChange={(event) => setSubject(event.target.value)} aria-label="Subject" />
            <Textarea value={body} onChange={(event) => setBody(event.target.value)} rows={9} aria-label="Body" />
            <div className="flex flex-wrap gap-1.5">
              {PLACEHOLDERS.map((placeholder) => (
                <code key={placeholder} className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  {placeholder}
                </code>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="outreach-cap">Drafts per day</Label>
              <Input id="outreach-cap" type="number" min={1} max={100} value={cap} onChange={(event) => setCap(Number(event.target.value))} className="w-20" />
            </div>
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="outreach-opens">Count opens in SweJobs</Label>
              <Switch id="outreach-opens" checked={trackOpens} onCheckedChange={setTrackOpens} />
            </div>
          </section>

          <Button className="w-full" onClick={save} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {url.trim() ? "Test and save" : "Save"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
