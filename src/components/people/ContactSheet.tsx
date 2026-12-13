import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Linkedin, Mail, MessageSquareReply, Send } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import type { OutreachTouch, Recruiter } from "@/hooks/useOutreach";
import { supabase } from "@/integrations/supabase/client";
import { addWorkingDays, toLocalIsoDate } from "@/lib/outreach";
import { safeExternalHref } from "@/lib/safeUrl";

const EMAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;

function formatDay(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

type ContactSheetProps = {
  contact: Recruiter | null;
  /** Their latest logged message, if any. */
  lastTouch: OutreachTouch | null;
  onOpenChange: (open: boolean) => void;
};

/**
 * One person, with or without an application: who they are, the last message you sent, and the next step.
 * You send messages yourself; this only logs them and sets the follow-up date Today reminds you of.
 */
export function ContactSheet({ contact, lastTouch, onOpenChange }: ContactSheetProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [details, setDetails] = useState({ name: "", title: "", company: "", email: "" });
  const [followUpOn, setFollowUpOn] = useState(() => toLocalIsoDate(addWorkingDays(new Date(), 5)));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDetails({ name: contact?.name ?? "", title: contact?.title ?? "", company: contact?.company ?? "", email: contact?.email ?? "" });
    setError(null);
  }, [contact]);

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["recruiters", user?.id] });
    void qc.invalidateQueries({ queryKey: ["outreach-touches", user?.id] });
  };

  const saveDetails = useMutation({
    mutationFn: async () => {
      const { error: updateError } = await supabase
        .from("recruiters")
        .update({
          name: details.name.trim() || contact!.name,
          title: details.title.trim() || null,
          company: details.company.trim() || null,
          email: details.email.trim().toLowerCase() || null,
        })
        .eq("id", contact!.id);
      if (updateError) throw updateError;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: "Details saved" });
    },
    onError: (failure: Error) => toast({ title: "Couldn't save the details", description: failure.message, variant: "destructive" }),
  });

  const logSent = useMutation({
    mutationFn: async () => {
      const { error: insertError } = await supabase.from("outreach_touches").insert({
        user_id: user!.id,
        recruiter_id: contact!.id,
        application_id: null,
        channel: contact?.email ? "email" : "linkedin",
        message: "",
        follow_up_on: followUpOn || null,
      });
      if (insertError) throw insertError;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: "Logged", description: followUpOn ? `Today will remind you on ${formatDay(followUpOn)}.` : undefined });
    },
    onError: (failure: Error) => toast({ title: "Couldn't log the message", description: failure.message, variant: "destructive" }),
  });

  const markReplied = useMutation({
    mutationFn: async (touchId: string) => {
      const { error: updateError } = await supabase.from("outreach_touches").update({ replied_at: new Date().toISOString() }).eq("id", touchId);
      if (updateError) throw updateError;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: "Marked as replied" });
    },
    onError: (failure: Error) => toast({ title: "Couldn't update", description: failure.message, variant: "destructive" }),
  });

  const submitDetails = (event: React.FormEvent) => {
    event.preventDefault();
    if (details.email.trim() && !EMAIL.test(details.email.trim())) {
      setError("That email address doesn't look right.");
      return;
    }
    setError(null);
    saveDetails.mutate();
  };

  const field = (key: keyof typeof details, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`contact-${key}`}>{label}</Label>
      <Input
        id={`contact-${key}`}
        value={details[key]}
        onChange={(event) => setDetails((current) => ({ ...current, [key]: event.target.value }))}
        {...props}
      />
    </div>
  );

  return (
    <Sheet open={!!contact} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{contact?.name}</SheetTitle>
          <SheetDescription>Send messages yourself; log them here and Today reminds you to follow up.</SheetDescription>
        </SheetHeader>

        <form onSubmit={submitDetails} className="mt-6 space-y-3" noValidate>
          {field("name", "Name", { autoComplete: "off" })}
          <div className="grid gap-3 sm:grid-cols-2">
            {field("title", "Title", { placeholder: "Recruiter" })}
            {field("company", "Company", { placeholder: "Spotify" })}
          </div>
          {field("email", "Email", { type: "email", placeholder: "name@company.com", "aria-invalid": error ? true : undefined })}
          {error ? (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="outline" size="sm" disabled={saveDetails.isPending}>
              Save details
            </Button>
            {contact?.email ? (
              <Button asChild variant="ghost" size="sm">
                <a href={`mailto:${contact.email}`}>
                  <Mail /> Email
                </a>
              </Button>
            ) : null}
            {safeExternalHref(contact?.linkedin_url) ? (
              <Button asChild variant="ghost" size="sm">
                <a href={safeExternalHref(contact?.linkedin_url) ?? undefined} target="_blank" rel="noopener noreferrer">
                  <Linkedin /> LinkedIn
                </a>
              </Button>
            ) : null}
          </div>
        </form>

        <section className="mt-8 space-y-3 border-t border-border pt-6" aria-label="Messages">
          {lastTouch ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">
                Last message {formatDay(lastTouch.sent_at)}
                {lastTouch.replied_at
                  ? ` · replied ${formatDay(lastTouch.replied_at)}`
                  : lastTouch.follow_up_on
                    ? ` · follow up ${formatDay(lastTouch.follow_up_on)}`
                    : ""}
              </span>
              {!lastTouch.replied_at ? (
                <Button size="sm" variant="ghost" onClick={() => markReplied.mutate(lastTouch.id)} disabled={markReplied.isPending}>
                  <MessageSquareReply /> They replied
                </Button>
              ) : (
                <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No message logged yet.</p>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="contact-follow-up">Follow up on</Label>
              <Input id="contact-follow-up" type="date" value={followUpOn} onChange={(event) => setFollowUpOn(event.target.value)} className="w-44" />
            </div>
            <Button size="sm" onClick={() => logSent.mutate()} disabled={logSent.isPending}>
              <Send /> I sent a message
            </Button>
          </div>
        </section>
      </SheetContent>
    </Sheet>
  );
}
