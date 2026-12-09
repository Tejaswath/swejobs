import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Linkedin, Mail, Phone, UserPlus, Users } from "lucide-react";
import { forwardRef, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useOutreachSettings } from "@/hooks/useOutreachGmail";
import { supabase } from "@/integrations/supabase/client";
import { createAppsScriptClient, gmailComposeUrl, gmailDraftUrl } from "@/lib/appsScript";
import { buildDraft } from "@/lib/outreachDraft";
import { getUserProfile } from "@/lib/profile";
import {
  blobToBase64,
  buildReachMessages,
  CONNECT_NOTE_LIMIT,
  extractEmailsFromText,
  followUpDate,
  linkedinSearches,
  parseJobtechContacts,
  type ReachContact,
} from "@/lib/reachHuman";
import { RESUME_BUCKET } from "@/lib/resumes";
import { cn } from "@/lib/utils";

type ReachHumanCardProps = {
  jobId: number;
  sourceName: string | null;
  description: string | null;
  company: string;
  role: string;
  userId: string | undefined;
  /** Set after the owner clicks Apply: the card asks them to reach a person now. */
  nudge?: boolean;
};

const JOBTECH_AD_URL = "https://jobsearch.api.jobtechdev.se/ad/";

/** Contacts the employer lists in a JobTech ad. Fetched live, never stored in the shared jobs table. */
function useListedContacts(jobId: number, sourceName: string | null) {
  return useQuery({
    queryKey: ["jobtech-contacts", jobId],
    enabled: sourceName === "jobtech",
    staleTime: 60 * 60_000,
    retry: false,
    queryFn: async () => {
      const response = await fetch(`${JOBTECH_AD_URL}${jobId}`, { headers: { accept: "application/json" } });
      if (!response.ok) return [];
      return parseJobtechContacts(await response.json());
    },
  });
}

async function defaultResume(userId: string) {
  const { data } = await supabase
    .from("resume_versions")
    .select("label, file_name, storage_path, mime_type, is_default, created_at")
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

export const ReachHumanCard = forwardRef<HTMLElement, ReachHumanCardProps>(function ReachHumanCard(
  { jobId, sourceName, description, company, role, userId, nudge = false },
  ref,
) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const listed = useListedContacts(jobId, sourceName);
  const settingsQuery = useOutreachSettings(userId);
  const profileQuery = useQuery({
    queryKey: ["user-profile", userId],
    enabled: !!userId,
    queryFn: () => getUserProfile(supabase, userId!),
  });
  const [personName, setPersonName] = useState("");
  const [personContact, setPersonContact] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [draftLink, setDraftLink] = useState<string | null>(null);

  const contacts = useMemo<ReachContact[]>(() => {
    const fromAd = listed.data ?? [];
    const known = new Set(fromAd.map((contact) => contact.email).filter(Boolean));
    const fromText = extractEmailsFromText(description)
      .filter((email) => !known.has(email))
      .slice(0, 3)
      .map((email) => ({ name: email, title: "Written in the ad", email, phone: null, source: "text" as const }));
    return [...fromAd, ...fromText];
  }, [listed.data, description]);

  const profile = profileQuery.data ?? null;
  const ownerName = profile?.full_name?.trim() || [profile?.first_name, profile?.last_name].filter(Boolean).join(" ");
  const pitch = profile?.headline?.trim() ?? "";
  // Until you type someone, messages greet the person the ad names.
  const listedName = contacts.find((contact) => contact.source === "ad" && !contact.name.includes("@"))?.name ?? "";
  const greetName = personName.trim() || listedName;
  const messages = buildReachMessages({ firstName: greetName, role, company, ownerName, pitch });
  const settings = settingsQuery.data ?? null;
  const gmailReady = !!settings?.apps_script_url && !!settings?.apps_script_secret;

  /** Saves the person to People (once) and logs a touch with a follow-up in 5 working days. */
  async function logTouch(person: { name: string; email: string | null; linkedin: string | null; title: string | null }, channel: string, message: string) {
    if (!userId) return;
    const email = person.email?.toLowerCase() ?? null;
    let recruiterId: string | null = null;
    const lookup = supabase.from("recruiters").select("id").eq("user_id", userId);
    const { data: existing } = await (email ? lookup.eq("email", email) : lookup.eq("name", person.name).eq("company", company)).maybeSingle();
    recruiterId = existing?.id ?? null;
    if (!recruiterId) {
      const { data, error } = await supabase
        .from("recruiters")
        .insert({ user_id: userId, name: person.name, email, company, title: person.title, linkedin_url: person.linkedin, notes: `About: ${role}` })
        .select("id")
        .single();
      if (error) throw error;
      recruiterId = data.id;
    }
    if (!message) return;
    const { data: application } = await supabase
      .from("applications")
      .select("id")
      .eq("user_id", userId)
      .eq("job_id", jobId)
      .maybeSingle();
    await supabase.from("outreach_touches").insert({
      user_id: userId,
      recruiter_id: recruiterId,
      application_id: application?.id ?? null,
      channel,
      message,
      follow_up_on: followUpDate(new Date()),
    });
    void queryClient.invalidateQueries({ queryKey: ["recruiters", userId] });
    void queryClient.invalidateQueries({ queryKey: ["outreach-touches", userId] });
  }

  const emailWithCv = useMutation({
    mutationFn: async (contact: ReachContact) => {
      if (!userId || !contact.email) throw new Error("No email for this person");
      const personal = buildReachMessages({ firstName: contact.name.includes("@") ? "" : contact.name, role, company, ownerName, pitch });
      const built = buildDraft({
        subject: personal.emailSubject,
        body: personal.emailBody,
        vars: { first_name: "", company, one_liner: "", role },
        profile: {
          full_name: ownerName,
          headline: pitch,
          linkedin_url: profile?.linkedin_url ?? "",
          github_url: profile?.github_url ?? "",
          portfolio_url: profile?.portfolio_url ?? "",
        },
        pixelUrl: null,
      });
      if (!gmailReady || !settings) {
        window.open(gmailComposeUrl(contact.email, built.subject, built.text), "_blank", "noopener,noreferrer");
        return { opened: "compose" as const, attached: false };
      }
      const resume = await defaultResume(userId);
      let attachments;
      if (resume?.storage_path) {
        const { data: file } = await supabase.storage.from(RESUME_BUCKET).download(resume.storage_path);
        if (file) {
          attachments = [{ name: resume.file_name || "CV.pdf", mimeType: resume.mime_type || "application/pdf", base64: await blobToBase64(file) }];
        }
      }
      const client = createAppsScriptClient(settings.apps_script_url!, settings.apps_script_secret!);
      const [result] = await client.createDrafts([{ key: `job-${jobId}`, to: contact.email, ...built, attachments }]);
      if (!result?.draftId) throw new Error(result?.error || "Gmail didn't create the draft");
      await logTouch({ name: contact.name, email: contact.email, linkedin: null, title: contact.title }, "email", built.text);
      if (result.messageId) {
        const account = await queryClient
          .fetchQuery({
            queryKey: ["gmail-account", settings.apps_script_url],
            staleTime: Infinity,
            queryFn: async () => (await client.ping()).email,
          })
          .catch(() => null);
        setDraftLink(gmailDraftUrl(result.messageId, account));
      }
      return { opened: "draft" as const, attached: (result.attached ?? 0) > 0, hadResume: !!attachments };
    },
    onSuccess: (outcome) => {
      if (outcome.opened === "compose") {
        toast({ title: "Opened in Gmail", description: "Connect Gmail under Outreach → settings to get drafts with your CV attached." });
      } else if (!outcome.attached) {
        toast({
          title: "Draft is in Gmail, without your CV",
          description: outcome.hadResume
            ? "Copy the latest script from Outreach → settings into Apps Script to attach CVs."
            : "Upload a CV under Resumes to have it attached.",
        });
      } else {
        toast({ title: "Draft with your CV is in Gmail", description: "Review it and press Send. Follow-up is set for 5 working days." });
      }
    },
    onError: (error) => toast({ title: "Couldn't create the draft", description: String((error as Error).message), variant: "destructive" }),
  });

  const savePerson = useMutation({
    mutationFn: async (contact: ReachContact) => logTouch({ name: contact.name, email: contact.email, linkedin: null, title: contact.title }, "", ""),
    onSuccess: () => toast({ title: "Saved to People" }),
    onError: () => toast({ title: "Couldn't save", variant: "destructive" }),
  });

  async function copy(kind: string, value: string, channel: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      window.setTimeout(() => setCopied((current) => (current === kind ? null : current)), 1500);
    } catch {
      toast({ title: "Couldn't copy", description: "Your browser blocked the clipboard.", variant: "destructive" });
      return;
    }
    const name = personName.trim();
    if (name && userId) {
      const contact = personContact.trim();
      const isEmail = contact.includes("@");
      try {
        await logTouch({ name, email: isEmail ? contact : null, linkedin: contact && !isEmail ? contact : null, title: null }, channel, value);
        toast({ title: `Copied. ${name.split(/\s+/)[0]} is in People`, description: "Follow-up is set for 5 working days." });
      } catch {
        // Copy worked; logging is best effort.
      }
    }
  }

  return (
    <section
      ref={ref}
      className={cn(
        "rounded-xl border bg-card p-5 shadow-card transition-colors",
        nudge ? "border-primary ring-2 ring-primary/20" : "border-border",
      )}
      aria-labelledby="reach-human-title"
    >
      <h2 id="reach-human-title" className="flex items-center gap-2 font-semibold">
        <Users className="h-4 w-4 text-muted-foreground" /> Reach a human
      </h2>
      <p className="mt-1 text-meta text-muted-foreground">
        {nudge ? "Applied? Put your CV in front of a person now." : "Send your CV to a person, not just the ATS."}
      </p>

      {contacts.length > 0 ? (
        <ul className="mt-4 space-y-3" aria-label="Contacts listed in the ad">
          {contacts.map((contact) => (
            <li key={`${contact.name}-${contact.email}`} className="rounded-lg border border-border p-3">
              <p className="truncate text-sm font-medium">{contact.name}</p>
              {contact.title ? <p className="truncate text-xs text-muted-foreground">{contact.title}</p> : null}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {contact.email ? (
                  <Button
                    size="sm"
                    className="h-7 gap-1 text-xs"
                    disabled={!userId || emailWithCv.isPending}
                    onClick={() => emailWithCv.mutate(contact)}
                  >
                    <Mail className="h-3.5 w-3.5" /> {gmailReady ? "Email with CV" : "Email"}
                  </Button>
                ) : null}
                {contact.phone ? (
                  <Button asChild size="sm" variant="outline" className="h-7 gap-1 text-xs">
                    <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>
                      <Phone className="h-3.5 w-3.5" /> Call
                    </a>
                  </Button>
                ) : null}
                {userId ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 gap-1 text-xs"
                    disabled={savePerson.isPending}
                    onClick={() => savePerson.mutate(contact)}
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Save
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : listed.isLoading ? (
        <p className="mt-4 text-xs text-muted-foreground">Checking the ad for a named contact…</p>
      ) : null}

      {draftLink ? (
        <Button asChild size="sm" variant="outline" className="mt-3 h-8 w-full gap-1 text-xs">
          <a href={draftLink} target="_blank" rel="noopener noreferrer">
            <Mail className="h-3.5 w-3.5" /> Open draft in Gmail
          </a>
        </Button>
      ) : null}

      <div className="mt-4">
        <p className="text-xs font-medium text-muted-foreground">Find people on LinkedIn</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {linkedinSearches(company).map((search) => (
            <Button key={search.label} asChild size="sm" variant="outline" className="h-7 gap-1 text-xs">
              <a href={search.url} target="_blank" rel="noopener noreferrer">
                <Linkedin className="h-3.5 w-3.5" /> {search.label}
              </a>
            </Button>
          ))}
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Message someone you found</p>
        <Input
          value={personName}
          onChange={(event) => setPersonName(event.target.value)}
          placeholder="Their name"
          aria-label="Their name"
          className="h-8 text-sm"
        />
        <Input
          value={personContact}
          onChange={(event) => setPersonContact(event.target.value)}
          placeholder="LinkedIn link or email (optional)"
          aria-label="LinkedIn link or email"
          className="h-8 text-sm"
        />
        <MessageBlock
          label="Connection note"
          hint={`${messages.connectNote.length}/${CONNECT_NOTE_LIMIT}`}
          value={messages.connectNote}
          copied={copied === "note"}
          onCopy={() => copy("note", messages.connectNote, "linkedin")}
        />
        <MessageBlock
          label="LinkedIn message"
          value={messages.linkedinMessage}
          copied={copied === "message"}
          onCopy={() => copy("message", messages.linkedinMessage, "linkedin")}
        />
        {personContact.includes("@") ? (
          <Button
            size="sm"
            className="h-8 w-full gap-1 text-xs"
            disabled={!userId || emailWithCv.isPending}
            onClick={() =>
              emailWithCv.mutate({ name: personName.trim() || personContact.trim(), title: null, email: personContact.trim().toLowerCase(), phone: null, source: "ad" })
            }
          >
            <Mail className="h-3.5 w-3.5" /> {gmailReady ? "Email them with CV" : "Email them"}
          </Button>
        ) : null}
        {!userId ? (
          <p className="text-xs text-muted-foreground">
            <Link to="/auth" className="font-medium text-primary hover:underline">
              Sign in
            </Link>{" "}
            to save people and get follow-up reminders.
          </p>
        ) : !gmailReady ? (
          <p className="text-xs text-muted-foreground">
            <Link to="/outreach" className="font-medium text-primary hover:underline">
              Connect Gmail
            </Link>{" "}
            to get drafts with your CV attached.
          </p>
        ) : null}
      </div>
    </section>
  );
});

function MessageBlock({ label, hint, value, copied, onCopy }: { label: string; hint?: string; value: string; copied: boolean; onCopy: () => void }) {
  return (
    <div className="rounded-lg bg-muted/60 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium">{label}</span>
        <span className="flex items-center gap-1">
          {hint ? <span className="text-[11px] tabular-nums text-muted-foreground">{hint}</span> : null}
          <Button size="sm" variant="ghost" className="h-6 gap-1 px-2 text-xs" onClick={onCopy} aria-label={`Copy ${label.toLowerCase()}`}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy"}
          </Button>
        </span>
      </div>
      <p className="mt-1 line-clamp-4 whitespace-pre-line text-xs text-muted-foreground">{value}</p>
    </div>
  );
}
