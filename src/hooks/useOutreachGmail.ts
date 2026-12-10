import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/hooks/use-toast";
import type { OutreachRow } from "@/hooks/useStartups";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { createAppsScriptClient } from "@/lib/appsScript";
import { getUserProfile } from "@/lib/profile";
import { isMissingTableError } from "@/lib/outreach";
import { buildDraft, DEFAULT_TEMPLATE, pickRole } from "@/lib/outreachDraft";
import { capRemaining, pickRowsToDraft, statusPatch } from "@/lib/outreachGenerate";
import { startupPixelUrl } from "@/lib/opens";
import type { YcJob } from "@/lib/startups";

export type OutreachSettings = Tables<"outreach_settings">;

const SYNC_KEY = "swejobs:outreach-sync-at";
const SYNC_EVERY_MS = 10 * 60_000;

function firstWord(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

export function useOutreachSettings(userId: string | undefined) {
  return useQuery({
    queryKey: ["outreach-settings", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("outreach_settings").select("*").eq("user_id", userId!).maybeSingle();
      if (error) {
        if (isMissingTableError(error)) return null;
        throw error;
      }
      return (data as OutreachSettings | null) ?? null;
    },
  });
}

async function ensureRecruiter(userId: string, row: OutreachRow): Promise<string | null> {
  if (row.recruiter_id) return row.recruiter_id;
  const email = row.email.trim().toLowerCase();
  const { data: existing } = await supabase.from("recruiters").select("id").eq("user_id", userId).eq("email", email).maybeSingle();
  if (existing?.id) return existing.id;
  const { data, error } = await supabase
    .from("recruiters")
    .insert({
      user_id: userId,
      name: row.founder_name || email,
      email,
      company: row.company_name,
      title: row.founder_title || "Founder",
      linkedin_url: row.linkedin_url ?? "",
      notes: "Startup outreach",
    })
    .select("id")
    .single();
  if (error) return null;
  return data.id;
}

/** Which Gmail the script runs as, so "Open draft" opens that mailbox even when it isn't Chrome's first account. */
export function useGmailAccount(settings: OutreachSettings | null | undefined, enabled = true) {
  const connected = !!settings?.apps_script_url && !!settings?.apps_script_secret;
  return useQuery({
    queryKey: ["gmail-account", settings?.apps_script_url],
    enabled: connected && enabled,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => (await createAppsScriptClient(settings!.apps_script_url!, settings!.apps_script_secret!).ping()).email,
  });
}

export function useOutreachGmail(userId: string | undefined, rows: OutreachRow[]) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const settingsQuery = useOutreachSettings(userId);
  const settings = settingsQuery.data ?? null;
  const connected = !!settings?.apps_script_url && !!settings?.apps_script_secret;
  const accountQuery = useGmailAccount(settings);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["startup-outreach", userId] });
    void queryClient.invalidateQueries({ queryKey: ["recruiters", userId] });
    void queryClient.invalidateQueries({ queryKey: ["outreach-touches", userId] });
  };
  const fail = (title: string) => (error: unknown) =>
    toast({ title, description: error instanceof Error ? error.message : String(error), variant: "destructive" });

  const saveSettings = useMutation({
    mutationFn: async (patch: Partial<Omit<OutreachSettings, "user_id">>) => {
      const { error } = await supabase.from("outreach_settings").upsert({ user_id: userId!, ...patch }, { onConflict: "user_id" });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["outreach-settings", userId] }),
    onError: fail("Could not save"),
  });

  const loadTemplate = async () => {
    if (!settings?.default_template_id) return DEFAULT_TEMPLATE;
    const { data } = await supabase.from("email_templates").select("subject, body").eq("id", settings.default_template_id).maybeSingle();
    return data?.subject || data?.body ? { subject: data.subject, body: data.body } : DEFAULT_TEMPLATE;
  };

  const generate = useMutation({
    mutationFn: async (n: number) => {
      if (!connected || !settings) throw new Error("Connect Gmail first");
      const picked = pickRowsToDraft(rows, n, capRemaining(rows, settings.daily_draft_cap, new Date()));
      if (!picked.length) return { created: 0, failed: 0, capped: capRemaining(rows, settings.daily_draft_cap, new Date()) === 0 };

      const [template, profile, startupsResult] = await Promise.all([
        loadTemplate(),
        getUserProfile(supabase, userId!),
        supabase
          .from("startups")
          .select("id, one_liner, jobs")
          .in("id", picked.map((row) => row.startup_id).filter(Boolean) as string[]),
      ]);
      const startups = new Map((startupsResult.data ?? []).map((item) => [item.id, item]));
      const signature = {
        full_name: profile?.full_name ?? "",
        headline: profile?.headline ?? "",
        linkedin_url: profile?.linkedin_url ?? "",
        github_url: profile?.github_url ?? "",
        portfolio_url: profile?.portfolio_url ?? "",
      };

      const drafts = picked.map((row) => {
        const startup = row.startup_id ? startups.get(row.startup_id) : undefined;
        const draft = buildDraft({
          subject: template.subject,
          body: template.body,
          vars: {
            first_name: firstWord(row.founder_name) || "there",
            company: row.company_name,
            one_liner: startup?.one_liner?.replace(/\.$/, "") ?? "",
            role: pickRole(startup?.jobs as YcJob[] | null),
          },
          profile: signature,
          pixelUrl: settings.track_opens && import.meta.env.VITE_SUPABASE_URL ? startupPixelUrl(import.meta.env.VITE_SUPABASE_URL, row.id) : null,
        });
        return { key: row.id, to: row.email, ...draft };
      });

      const client = createAppsScriptClient(settings.apps_script_url!, settings.apps_script_secret!);
      const results = await client.createDrafts(drafts);
      const now = new Date().toISOString();
      let created = 0;
      for (const result of results) {
        const row = picked.find((item) => item.id === result.key);
        if (!row || result.error || !result.draftId) continue;
        const recruiterId = await ensureRecruiter(userId!, row);
        const { error } = await supabase
          .from("startup_outreach")
          .update({
            status: "drafted",
            gmail_draft_id: result.draftId,
            gmail_message_id: result.messageId ?? null,
            gmail_thread_id: result.threadId ?? null,
            drafted_at: now,
            recruiter_id: recruiterId,
          })
          .eq("id", row.id);
        if (!error) created += 1;
      }
      return { created, failed: results.length - created, capped: false };
    },
    onSuccess: (result) => {
      refresh();
      toast({
        title: result.created
          ? `${result.created} draft${result.created === 1 ? "" : "s"} in Gmail`
          : result.capped
            ? "Daily limit reached"
            : "Nothing to draft",
        description: result.failed ? `${result.failed} could not be created` : undefined,
      });
    },
    onError: fail("Could not create drafts"),
  });

  const sync = useMutation({
    mutationFn: async () => {
      if (!connected || !settings) return 0;
      const tracked = rows.filter((row) => (row.status === "drafted" || row.status === "sent") && (row.gmail_draft_id || row.gmail_thread_id));
      if (!tracked.length) return 0;
      const client = createAppsScriptClient(settings.apps_script_url!, settings.apps_script_secret!);
      const results = await client.status(
        tracked.map((row) => ({ key: row.id, draftId: row.gmail_draft_id, threadId: row.gmail_thread_id })),
      );
      let changed = 0;
      for (const result of results) {
        const row = tracked.find((item) => item.id === result.key);
        if (!row) continue;
        const patch = statusPatch(row, result);
        if (!patch) continue;
        const { error } = await supabase.from("startup_outreach").update(patch).eq("id", row.id);
        if (error) continue;
        changed += 1;
        if (patch.status === "sent" && row.recruiter_id) {
          await supabase.from("outreach_touches").insert({
            user_id: userId!,
            recruiter_id: row.recruiter_id,
            channel: "email",
            message: `Startup outreach: ${row.company_name}`,
            sent_at: patch.sent_at,
            follow_up_on: patch.follow_up_on ?? null,
          });
        }
        if (patch.status === "replied" && row.recruiter_id) {
          await supabase
            .from("outreach_touches")
            .update({ replied_at: patch.replied_at })
            .eq("user_id", userId!)
            .eq("recruiter_id", row.recruiter_id)
            .is("replied_at", null);
        }
      }
      localStorage.setItem(SYNC_KEY, String(Date.now()));
      return changed;
    },
    onSuccess: (changed) => {
      if (changed) refresh();
    },
    onError: fail("Could not check Gmail"),
  });

  const syncIsDue = () => Date.now() - Number(localStorage.getItem(SYNC_KEY) ?? 0) > SYNC_EVERY_MS;

  return { settings, settingsLoading: settingsQuery.isLoading, connected, gmailAccount: accountQuery.data ?? null, saveSettings, generate, sync, syncIsDue };
}
