import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink, Mail, PenLine } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { Button, type ButtonProps } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useApplyMethod } from "@/hooks/useJobtechAd";
import { useOutreachSettings } from "@/hooks/useOutreachGmail";
import { supabase } from "@/integrations/supabase/client";
import { applicationEmail, assistantPrompt, scriptCanAttach } from "@/lib/applyKit";
import { applyHref } from "@/lib/applyLink";
import { createAppsScriptClient, gmailComposeUrl, gmailDraftUrl } from "@/lib/appsScript";
import { copyText } from "@/lib/clipboard";
import { buildDraft } from "@/lib/outreachDraft";
import { getUserProfile } from "@/lib/profile";
import { defaultResumeAttachment, fetchDefaultResume } from "@/lib/resumes";
import { cn } from "@/lib/utils";

export type ApplyKitJob = {
  id: number;
  headline: string;
  /** The title as shown (English when there is a translation). */
  title: string;
  company: string;
  source_name?: string | null;
  source_url?: string | null;
};

type Toast = ReturnType<typeof useToast>["toast"];

/** Copies one line for your AI assistant; if the browser blocks copying, shows the line to copy by hand. */
async function copyAssistantPrompt(job: ApplyKitJob, toast: Toast) {
  const prompt = assistantPrompt({ id: job.id, title: job.title, company: job.company });
  if (await copyText(prompt)) {
    toast({
      title: "Prompt copied",
      description: "Paste it in your AI assistant with the SweJobs connector. It tailors your CV and cover letter for this role and can put the email in your Gmail drafts.",
    });
  } else {
    toast({ title: "Copy this into your AI assistant", description: prompt });
  }
}

/** Copies one line for your AI assistant; the SweJobs connector reads the job and does the rest. */
export function PrepareWithAiButton({ job, className, variant = "ghost", size = "default" }: { job: ApplyKitJob; className?: string; variant?: ButtonProps["variant"]; size?: ButtonProps["size"] }) {
  const { toast } = useToast();
  return (
    <Button type="button" variant={variant} size={size} className={cn("text-muted-foreground", className)} onClick={() => void copyAssistantPrompt(job, toast)}>
      <PenLine /> Prepare with AI
    </Button>
  );
}

type ApplyButtonProps = {
  job: ApplyKitJob;
  userId: string | undefined;
  applied: boolean;
  onMarkApplied?: () => void;
  /** The usual Apply link was clicked (Explore then asks "Did you apply?"). */
  onOpenPosting?: () => void;
  label?: string;
  className?: string;
  size?: ButtonProps["size"];
};

/** Apply: the employer's page, or, when the ad says to apply by email, a Gmail draft with your CV. */
export function ApplyButton({ job, userId, applied, onMarkApplied, onOpenPosting, label = "Apply", className, size }: ApplyButtonProps) {
  const { email, reference } = useApplyMethod(job);
  const [open, setOpen] = useState(false);
  const href = applyHref(job) ?? job.source_url ?? null;

  // Drafts need an account (your profile, your Gmail); signed out, the ad itself says how to apply.
  if (email && userId) {
    return (
      <>
        <Button type="button" size={size} className={cn("gap-2", className)} onClick={() => setOpen(true)}>
          <Mail /> Apply by email
        </Button>
        <ApplyByEmailDialog
          open={open}
          onOpenChange={setOpen}
          job={job}
          to={email}
          reference={reference}
          userId={userId}
          applied={applied}
          onMarkApplied={onMarkApplied}
        />
      </>
    );
  }
  if (!href) return null;
  return (
    <Button asChild size={size} className={cn("gap-2", className)}>
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onOpenPosting}>
        {label} <ExternalLink />
      </a>
    </Button>
  );
}

type ApplyByEmailDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: ApplyKitJob;
  to: string;
  reference: string | null;
  userId: string | undefined;
  applied: boolean;
  onMarkApplied?: () => void;
};

type DraftOutcome = { kind: "compose" } | { kind: "draft"; link: string | null; attached: boolean; wantedCv: boolean };

export function ApplyByEmailDialog({ open, onOpenChange, job, to: defaultTo, reference, userId, applied, onMarkApplied }: ApplyByEmailDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const settingsQuery = useOutreachSettings(userId);
  const settings = settingsQuery.data ?? null;
  const gmailReady = !!settings?.apps_script_url && !!settings?.apps_script_secret;
  const profileQuery = useQuery({
    queryKey: ["user-profile", userId],
    enabled: !!userId && open,
    queryFn: () => getUserProfile(supabase, userId!),
  });
  const resumeQuery = useQuery({
    queryKey: ["default-resume", userId],
    enabled: !!userId && open,
    queryFn: () => fetchDefaultResume(supabase, userId!),
  });
  const pingQuery = useQuery({
    queryKey: ["gmail-ping", settings?.apps_script_url],
    enabled: open && gmailReady,
    staleTime: 30 * 60_000,
    retry: false,
    queryFn: () => createAppsScriptClient(settings!.apps_script_url!, settings!.apps_script_secret!).ping(),
  });

  const profile = profileQuery.data ?? null;
  const ownerName = profile?.full_name?.trim() || [profile?.first_name, profile?.last_name].filter(Boolean).join(" ");
  // The email quotes the ad's own title (not our translation), so it matches what the employer posted.
  const template = useMemo(
    () => applicationEmail({ title: job.headline, reference, ownerName, pitch: profile?.headline ?? "" }),
    [job.headline, reference, ownerName, profile?.headline],
  );

  const [to, setTo] = useState(defaultTo);
  const [subject, setSubject] = useState(template.subject);
  const [body, setBody] = useState(template.body);
  const [attachCv, setAttachCv] = useState(true);
  const [edited, setEdited] = useState(false);
  const [outcome, setOutcome] = useState<DraftOutcome | null>(null);

  // Fill the form from the template until you type in it; start fresh for each role.
  useEffect(() => {
    if (!open) {
      setEdited(false);
      setOutcome(null);
      return;
    }
    if (edited) return;
    setTo(defaultTo);
    setSubject(template.subject);
    setBody(template.body);
  }, [open, edited, defaultTo, template.subject, template.body]);

  const hasCv = !!resumeQuery.data?.storage_path;
  const oldScript = gmailReady && attachCv && hasCv && pingQuery.isSuccess && !scriptCanAttach(pingQuery.data?.version);
  const validTo = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to.trim());

  const createDraft = useMutation({
    mutationFn: async (): Promise<DraftOutcome> => {
      if (!userId) throw new Error("Sign in to create drafts.");
      const built = buildDraft({
        subject,
        body,
        vars: { first_name: "", company: job.company, one_liner: "", role: job.headline },
        profile: {
          full_name: ownerName,
          headline: "",
          linkedin_url: profile?.linkedin_url ?? "",
          github_url: profile?.github_url ?? "",
          portfolio_url: profile?.portfolio_url ?? "",
        },
        pixelUrl: null,
      });
      const recipient = to.trim().toLowerCase();
      if (!gmailReady || !settings) {
        window.open(gmailComposeUrl(recipient, built.subject, built.text), "_blank", "noopener,noreferrer");
        return { kind: "compose" };
      }
      const resume = attachCv ? await defaultResumeAttachment(supabase, userId) : null;
      const client = createAppsScriptClient(settings.apps_script_url!, settings.apps_script_secret!);
      const [result] = await client.createDrafts([{ key: `apply-${job.id}`, to: recipient, ...built, attachments: resume ? [resume.attachment] : undefined }]);
      if (!result?.draftId) throw new Error(result?.error || "Gmail didn't create the draft");
      const account = pingQuery.data?.email ?? (await client.ping().then((ping) => ping.email).catch(() => null));
      return { kind: "draft", link: result.messageId ? gmailDraftUrl(result.messageId, account) : null, attached: (result.attached ?? 0) > 0, wantedCv: !!resume };
    },
    onSuccess: (result) => {
      setOutcome(result);
      void queryClient.invalidateQueries({ queryKey: ["gmail-ping"] });
      if (result.kind === "compose") {
        toast({ title: "Opened in Gmail", description: "Attach your CV there. Connect Gmail under Outreach → settings to get drafts with it attached." });
      } else if (result.wantedCv && !result.attached) {
        toast({ title: "Draft is in Gmail, without your CV", description: "Update the Gmail script from Outreach → settings, or attach the CV in Gmail." });
      }
    },
    onError: (error) => toast({ title: "Couldn't create the draft", description: String((error as Error).message), variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Apply by email</DialogTitle>
          <DialogDescription>
            {job.company || "This employer"} takes applications by email. This makes a draft in your Gmail; you read it and press Send.
          </DialogDescription>
        </DialogHeader>

        {outcome?.kind === "draft" ? (
          <div className="space-y-4 py-2">
            <p className="flex items-center gap-2 text-sm">
              <CheckCircle2 className="h-4 w-4 text-success" /> The draft is in Gmail{outcome.attached ? " with your CV attached" : ""}.
            </p>
            <div className="flex flex-wrap gap-2">
              {outcome.link ? (
                <Button asChild>
                  <a href={outcome.link} target="_blank" rel="noopener noreferrer">
                    Open draft <ExternalLink />
                  </a>
                </Button>
              ) : null}
              {onMarkApplied ? (
                <Button
                  variant="outline"
                  disabled={applied}
                  onClick={() => {
                    onMarkApplied();
                    onOpenChange(false);
                  }}
                >
                  <CheckCircle2 /> {applied ? "Applied" : "I sent it"}
                </Button>
              ) : null}
            </div>
          </div>
        ) : outcome?.kind === "compose" ? (
          <div className="space-y-4 py-2">
            <p className="text-sm">Gmail opened in a new tab. Attach your CV there and press Send.</p>
            <div className="flex flex-wrap gap-2">
              {onMarkApplied ? (
                <Button
                  disabled={applied}
                  onClick={() => {
                    onMarkApplied();
                    onOpenChange(false);
                  }}
                >
                  <CheckCircle2 /> {applied ? "Applied" : "I sent it"}
                </Button>
              ) : null}
              <Button variant="ghost" onClick={() => setOutcome(null)}>
                Back to the email
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (validTo) createDraft.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="apply-email-to">To</Label>
              <Input
                id="apply-email-to"
                type="email"
                value={to}
                onChange={(event) => {
                  setEdited(true);
                  setTo(event.target.value);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="apply-email-subject">Subject</Label>
              <Input
                id="apply-email-subject"
                value={subject}
                onChange={(event) => {
                  setEdited(true);
                  setSubject(event.target.value);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="apply-email-body">Message</Label>
              <Textarea
                id="apply-email-body"
                rows={9}
                value={body}
                onChange={(event) => {
                  setEdited(true);
                  setBody(event.target.value);
                }}
              />
              <p className="text-xs text-muted-foreground">Your name and links are added below the message.</p>
            </div>
            {gmailReady ? (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={attachCv && hasCv} disabled={!hasCv} onCheckedChange={(value) => setAttachCv(value === true)} />
                {hasCv ? `Attach my CV (${resumeQuery.data?.file_name || resumeQuery.data?.label || "CV.pdf"})` : "No CV to attach yet"}
              </label>
            ) : (
              <p className="text-xs text-muted-foreground">
                Gmail isn't connected, so this opens a new email in Gmail without the CV.{" "}
                <Link to="/outreach" className="font-medium text-primary hover:underline">
                  Connect Gmail
                </Link>
              </p>
            )}
            {oldScript ? (
              <p className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                Your Gmail script is older than SweJobs, so the draft may arrive without your CV. Copy the new script from{" "}
                <Link to="/outreach" className="font-medium underline">
                  Outreach → settings
                </Link>{" "}
                and deploy a new version.
              </p>
            ) : null}
            <DialogFooter className="gap-2 pt-2 sm:justify-between">
              <Button type="button" variant="ghost" className="text-muted-foreground" onClick={() => void copyAssistantPrompt(job, toast)}>
                <PenLine /> Write it with AI
              </Button>
              <Button type="submit" disabled={!validTo || !userId || createDraft.isPending}>
                <Mail /> {gmailReady ? "Create Gmail draft" : "Open in Gmail"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
