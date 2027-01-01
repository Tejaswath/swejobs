import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router";

import { AppLayout } from "@/components/AppLayout";
import { ConsultancyList } from "@/components/outreach/ConsultancyList";
import { ExploreLenses } from "@/components/explore/ExploreLenses";
import { OutreachSegments } from "@/components/outreach/OutreachSegments";
import { useAuth } from "@/hooks/useAuth";
import { useConsultancyJobs } from "@/hooks/useConsultancyJobs";
import { useOutreachSettings } from "@/hooks/useOutreachGmail";
import { useStartupOutreach } from "@/hooks/useStartups";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { createAppsScriptClient } from "@/lib/appsScript";
import { CONSULTANCIES } from "@/lib/consultancies";
import { buildConsultancyRows, type ConsultancyRow } from "@/lib/consultancyRanking";
import { getErrorMessage } from "@/lib/errors";
import { jobDisplayTitle } from "@/lib/jobListDisplay";
import { buildDraft, consultancyDraftVars, CONSULTANCY_TEMPLATE } from "@/lib/outreachDraft";
import { capRemaining } from "@/lib/outreachGenerate";
import { getUserProfile } from "@/lib/profile";

function introFor(row: ConsultancyRow, profile: Awaited<ReturnType<typeof getUserProfile>>) {
  const bestTitle = row.best && !row.best.restricted ? jobDisplayTitle(row.best.job) : null;
  return buildDraft({
    ...CONSULTANCY_TEMPLATE,
    vars: consultancyDraftVars(row.entry, bestTitle),
    profile: {
      full_name: profile?.full_name ?? "",
      headline: profile?.headline ?? "",
      linkedin_url: profile?.linkedin_url ?? "",
      github_url: profile?.github_url ?? "",
      portfolio_url: profile?.portfolio_url ?? "",
    },
    pixelUrl: null,
  });
}

export default function Consultancies() {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const jobsQuery = useConsultancyJobs(!!userId);
  const outreachQuery = useStartupOutreach(userId);
  const settingsQuery = useOutreachSettings(userId);
  const profileQuery = useQuery({
    queryKey: ["user-profile", userId],
    enabled: !!userId,
    queryFn: () => getUserProfile(supabase, userId!),
  });
  const [draftingKey, setDraftingKey] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Consultancies | SweJobs";
  }, []);

  const outreachRows = useMemo(() => outreachQuery.data?.rows ?? [], [outreachQuery.data]);
  const settings = settingsQuery.data ?? null;
  const gmailReady = !!settings?.apps_script_url && !!settings?.apps_script_secret;

  const rows = useMemo(() => {
    const contacted = new Set(
      outreachRows.filter((row) => row.status !== "queued").map((row) => row.company_name.trim().toLowerCase()),
    );
    return buildConsultancyRows(CONSULTANCIES, jobsQuery.data ?? [], new Date(), contacted);
  }, [jobsQuery.data, outreachRows]);

  const draft = useMutation({
    mutationFn: async (row: ConsultancyRow) => {
      const email = row.entry.contactEmail?.trim().toLowerCase();
      if (!userId || !email || !settings?.apps_script_url || !settings.apps_script_secret) throw new Error("Connect Gmail first");
      if (outreachRows.some((item) => item.email.trim().toLowerCase() === email && item.status !== "queued")) {
        throw new Error(`You already have a draft or email to ${row.entry.name}.`);
      }
      if (capRemaining(outreachRows, settings.daily_draft_cap, new Date()) <= 0) throw new Error("Daily draft limit reached");
      const built = introFor(row, profileQuery.data ?? (await getUserProfile(supabase, userId)));
      const client = createAppsScriptClient(settings.apps_script_url, settings.apps_script_secret);
      const [result] = await client.createDrafts([{ key: row.entry.key, to: email, ...built }]);
      if (!result?.draftId) throw new Error(result?.error || "Gmail didn't create the draft");
      const { error } = await supabase.from("startup_outreach").insert({
        user_id: userId,
        company_name: row.entry.name,
        company_website: row.entry.careersUrl,
        email,
        email_confidence: "high",
        founder_name: "",
        founder_title: "Recruitment",
        status: "drafted",
        gmail_draft_id: result.draftId,
        gmail_message_id: result.messageId ?? null,
        gmail_thread_id: result.threadId ?? null,
        drafted_at: new Date().toISOString(),
        score: 0,
      });
      if (error) throw error;
    },
    onMutate: (row) => setDraftingKey(row.entry.key),
    onSettled: () => setDraftingKey(null),
    onSuccess: (_, row) => {
      void queryClient.invalidateQueries({ queryKey: ["startup-outreach", userId] });
      toast({ title: `Draft to ${row.entry.name} is in Gmail`, description: "Review it there. It's tracked under Startups → Drafted." });
    },
    onError: (error) => toast({ title: "Couldn't create the draft", description: getErrorMessage(error), variant: "destructive" }),
  });

  const copyIntro = async (row: ConsultancyRow) => {
    const built = introFor(row, profileQuery.data ?? null);
    try {
      await navigator.clipboard.writeText(`Subject: ${built.subject}\n\n${built.text}`);
      toast({
        title: "Intro copied",
        description: row.entry.openApplicationUrl
          ? "Paste it into their open application form or an email."
          : "Paste it into an email or their careers form.",
      });
    } catch {
      toast({ title: "Couldn't copy", description: "Your browser blocked the clipboard.", variant: "destructive" });
    }
  };

  if (!loading && !user) return <Navigate to="/auth" replace />;

  const withRoles = rows.filter((row) => row.openCount > 0).length;

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="font-serif text-page">Explore</h1>
          <ExploreLenses current="startups" signedIn />
        </div>
        <div className="mt-4">
          <OutreachSegments />
        </div>
        <p className="mt-1 max-w-2xl text-meta text-muted-foreground">
          {jobsQuery.data ? `${withRoles} of ${rows.length} firms have junior roles open to you.` : "Firms that hire juniors all year."}
        </p>

        <div className="mt-4">
          {jobsQuery.isLoading ? (
            <p className="py-10 text-sm text-muted-foreground">Loading consultancies…</p>
          ) : jobsQuery.isError ? (
            <p className="py-6 text-sm text-danger">Couldn't load roles. {getErrorMessage(jobsQuery.error)}</p>
          ) : (
            <ConsultancyList
              rows={rows}
              gmailReady={gmailReady}
              draftingKey={draftingKey}
              onCopyIntro={(row) => void copyIntro(row)}
              onDraft={(row) => draft.mutate(row)}
            />
          )}
        </div>
        <p className="mt-6 border-t border-border pt-4 text-micro text-muted-foreground">
          Links checked 9 Dec 2026. A Gmail draft appears only where the firm publishes a recruiting address; nothing leaves
          Gmail until you choose to.
        </p>
      </div>
    </AppLayout>
  );
}
