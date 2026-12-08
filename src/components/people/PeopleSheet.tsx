import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Copy, Mail, MessageSquareReply, Send, UserPlus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useEmailTemplates, useOutreachTouches, useRecruiters, type Recruiter } from "@/hooks/useOutreach";
import { supabase } from "@/integrations/supabase/client";
import { addWorkingDays, fillTemplate, firstName, mailtoHref, toLocalIsoDate } from "@/lib/outreach";
import { sameCompany } from "@/lib/people";
import { cn } from "@/lib/utils";

export type PeopleApplication = { id: string; company: string; job_title: string };

const BUILT_IN_TEMPLATE = {
  id: "built-in",
  name: "Short intro after applying",
  subject: "{role} at {company}",
  body:
    "Hi {first_name},\n\nI just applied for the {role} role at {company} and wanted to say hello directly. " +
    "I'd love to hear what the team is working on, and I'm happy to share more about my background if useful.\n\n" +
    "Thanks for your time,\n",
};

const CHANNEL_LABELS = { email: "Email", linkedin: "LinkedIn", other: "Other" } as const;
type Channel = keyof typeof CHANNEL_LABELS;

function formatDay(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

type PeopleSheetProps = {
  application: PeopleApplication | null;
  /** Open straight on the message for this contact. */
  contactId?: string | null;
  onOpenChange(open: boolean): void;
};

/** Contacts for one application: add someone, draft a message, copy or open it in your mail app, log it, follow up. */
export function PeopleSheet({ application, contactId, onOpenChange }: PeopleSheetProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const recruitersQuery = useRecruiters(user?.id);
  const touchesQuery = useOutreachTouches(user?.id);
  const templatesQuery = useEmailTemplates(user?.id);

  const [newContact, setNewContact] = useState({ name: "", email: "", title: "" });
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState<string>(BUILT_IN_TEMPLATE.id);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [channel, setChannel] = useState<Channel>("email");
  const [adding, setAdding] = useState(false);

  const contacts = useMemo(
    () => (recruitersQuery.data ?? []).filter((recruiter) => application && sameCompany(recruiter.company, application.company)),
    [application, recruitersQuery.data],
  );
  const templates = useMemo(() => [BUILT_IN_TEMPLATE, ...(templatesQuery.data ?? [])], [templatesQuery.data]);
  const selectedContact = contacts.find((contact) => contact.id === selectedContactId) ?? null;
  const tableMissing = touchesQuery.data?.tableMissing ?? false;
  const touches = touchesQuery.data?.touches ?? [];

  useEffect(() => {
    setSelectedContactId(contactId ?? null);
    setNewContact({ name: "", email: "", title: "" });
    setAdding(false);
  }, [application?.id, contactId]);

  useEffect(() => {
    if (!application || !selectedContact) return;
    const template = templates.find((item) => item.id === templateId) ?? BUILT_IN_TEMPLATE;
    const vars = { first_name: firstName(selectedContact.name), company: application.company, role: application.job_title };
    setSubject(fillTemplate(template.subject, vars));
    setBody(fillTemplate(template.body, vars));
    setChannel(selectedContact.email ? "email" : selectedContact.linkedin_url ? "linkedin" : "other");
  }, [application, selectedContact, templateId, templates]);

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["recruiters", user?.id] });
    void qc.invalidateQueries({ queryKey: ["outreach-touches", user?.id] });
  };

  const addContact = useMutation({
    mutationFn: async () => {
      if (!application) throw new Error("No application selected.");
      const { data, error } = await supabase
        .from("recruiters")
        .insert({
          user_id: user!.id,
          name: newContact.name.trim(),
          email: newContact.email.trim() || null,
          title: newContact.title.trim(),
          company: application.company,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: (id) => {
      invalidate();
      setNewContact({ name: "", email: "", title: "" });
      setAdding(false);
      setSelectedContactId(id);
    },
    onError: (error: Error) => toast({ title: "Could not add contact", description: error.message, variant: "destructive" }),
  });

  const markSent = useMutation({
    mutationFn: async () => {
      if (!application || !selectedContact) throw new Error("Pick a contact first.");
      const { error } = await supabase.from("outreach_touches").insert({
        user_id: user!.id,
        recruiter_id: selectedContact.id,
        application_id: application.id,
        channel,
        message: subject ? `${subject}\n\n${body}` : body,
        follow_up_on: toLocalIsoDate(addWorkingDays(new Date(), 5)),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: "Logged", description: "We'll remind you to follow up in 5 working days." });
    },
    onError: (error: Error) => toast({ title: "Could not log message", description: error.message, variant: "destructive" }),
  });

  const markReplied = useMutation({
    mutationFn: async (touchId: string) => {
      const { error } = await supabase
        .from("outreach_touches")
        .update({ replied_at: new Date().toISOString() })
        .eq("id", touchId);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: "Marked as replied" });
    },
    onError: (error: Error) => toast({ title: "Could not update", description: error.message, variant: "destructive" }),
  });

  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(subject ? `${subject}\n\n${body}` : body);
      toast({ title: "Copied", description: "Paste it wherever you're sending it, then mark it as sent." });
    } catch {
      toast({ title: "Could not copy", description: "Select the text and copy it manually.", variant: "destructive" });
    }
  };

  const lastTouchFor = (contact: Recruiter) => touches.find((touch) => touch.recruiter_id === contact.id) ?? null;

  return (
    <Sheet open={!!application} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>People at {application?.company}</SheetTitle>
          <SheetDescription>
            {application?.job_title}. Draft a message, send it yourself, and SweJobs reminds you to follow up.
          </SheetDescription>
        </SheetHeader>

        {tableMissing ? (
          <p className="mt-4 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning">
            Message logging needs a one-time database update (migration 20261209120000_outreach_touches). You can still
            add contacts and copy drafts.
          </p>
        ) : null}

        <section className="mt-6 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Contacts</h3>
            {contacts.length > 0 && !adding ? (
              <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs" onClick={() => setAdding(true)}>
                <UserPlus className="h-3.5 w-3.5" /> Add someone
              </Button>
            ) : null}
          </div>
          {contacts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No one saved at {application?.company} yet. Add a recruiter or engineer.</p>
          ) : (
            <ul className="space-y-2">
              {contacts.map((contact) => {
                const last = lastTouchFor(contact);
                return (
                  <li key={contact.id}>
                    <button
                      type="button"
                      onClick={() => {
                        markSent.reset();
                        setSelectedContactId(contact.id);
                      }}
                      className={cn(
                        "w-full rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                        selectedContactId === contact.id
                          ? "border-primary/40 bg-brand-soft"
                          : "border-border bg-card hover:bg-accent/50",
                      )}
                    >
                      <p className="text-sm font-medium">{contact.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {[contact.title, contact.email].filter(Boolean).join(" · ") || "No email saved"}
                      </p>
                      {last ? (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {last.replied_at
                            ? `Replied ${formatDay(last.replied_at)}`
                            : `Contacted ${formatDay(last.sent_at)}${last.follow_up_on ? ` · follow up ${formatDay(last.follow_up_on)}` : ""}`}
                        </p>
                      ) : null}
                    </button>
                    {last && !last.replied_at ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="mt-1 h-7 gap-1.5 text-xs"
                        disabled={markReplied.isPending}
                        onClick={() => markReplied.mutate(last.id)}
                      >
                        <MessageSquareReply className="h-3.5 w-3.5" /> Got a reply
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}

          {contacts.length === 0 || adding ? (
          <form
            className="grid gap-2 rounded-xl border border-dashed border-border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (newContact.name.trim()) addContact.mutate();
            }}
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="people-name" className="text-xs">Name</Label>
                <Input id="people-name" value={newContact.name} onChange={(e) => setNewContact({ ...newContact, name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="people-title" className="text-xs">Title</Label>
                <Input id="people-title" value={newContact.title} onChange={(e) => setNewContact({ ...newContact, title: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="people-email" className="text-xs">Email (optional)</Label>
              <Input id="people-email" type="email" value={newContact.email} onChange={(e) => setNewContact({ ...newContact, email: e.target.value })} />
            </div>
            <Button type="submit" size="sm" variant="outline" className="h-8 gap-1.5 text-xs" disabled={!newContact.name.trim() || addContact.isPending}>
              <UserPlus className="h-3.5 w-3.5" /> Add contact
            </Button>
          </form>
          ) : null}
        </section>

        {selectedContact ? (
          <section className="mt-6 space-y-3 rounded-xl border border-border bg-card p-4 shadow-card">
            <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Message to {firstName(selectedContact.name)}</h3>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger className="h-8 text-xs" aria-label="Template">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {templates.map((template) => (
                  <SelectItem key={template.id} value={template.id}>
                    {template.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
            <Textarea aria-label="Message" rows={8} value={body} onChange={(e) => setBody(e.target.value)} />
            {/\{(first_name|company|role)\}/.test(`${subject} ${body}`) ? (
              <p className="text-[11px] text-warning">Fill in the {"{placeholders}"} before sending.</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={copyDraft}>
                <Copy className="h-3.5 w-3.5" /> Copy
              </Button>
              {selectedContact.email ? (
                <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" asChild>
                  <a href={mailtoHref(selectedContact.email, subject, body)}>
                    <Mail className="h-3.5 w-3.5" /> Open in mail app
                  </a>
                </Button>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <Select value={channel} onValueChange={(value) => setChannel(value as Channel)}>
                <SelectTrigger className="h-8 w-32 text-xs" aria-label="Sent via">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(CHANNEL_LABELS) as Channel[]).map((key) => (
                    <SelectItem key={key} value={key}>
                      {CHANNEL_LABELS[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                className="h-8 gap-1.5 text-xs"
                disabled={tableMissing || markSent.isPending}
                onClick={() => markSent.mutate()}
              >
                {markSent.isSuccess ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />} Mark as sent
              </Button>
            </div>
          </section>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
