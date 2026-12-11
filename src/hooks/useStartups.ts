import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";
import { domainFromWebsite, guessFounderEmails, hasMx } from "@/lib/emailGuess";
import { companySiteFromUrl, type FreshRole } from "@/lib/freshRoles";
import { getErrorMessage } from "@/lib/errors";
import { isMissingTableError } from "@/lib/outreach";
import type { Founder, Startup } from "@/lib/startups";

export type OutreachRow = Tables<"startup_outreach">;
export type OutreachStatus = "queued" | "drafted" | "sent" | "replied" | "skipped" | "not_interested";

/** Light columns for the list; founders/jobs are fetched per company when queued. */
const DISCOVER_COLUMNS =
  "id, slug, name, website, domain, one_liner, batch, batch_date, team_size, locations, regions, tags, industry, is_hiring, logo_url";

function yearsAgo(years: number): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() - years);
  return date.toISOString().slice(0, 10);
}

/** Hiring startups. Recent batches only unless `allBatches`, to keep egress low. */
export function useStartups(allBatches: boolean) {
  return useQuery({
    queryKey: ["startups", allBatches],
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      let query = supabase.from("startups").select(DISCOVER_COLUMNS).eq("is_hiring", true).limit(2000);
      if (!allBatches) query = query.gte("batch_date", yearsAgo(3));
      const { data, error } = await query;
      if (error) {
        if (isMissingTableError(error)) return { startups: [] as Startup[], tableMissing: true };
        throw error;
      }
      const startups = (data ?? []).map((row) => ({ ...row, founders: null, jobs: null })) as Startup[];
      return { startups, tableMissing: false };
    },
  });
}

export function useUserSkills(userId: string | undefined) {
  return useQuery({
    queryKey: ["user-skills", userId],
    enabled: !!userId,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("user_skills").select("skill").eq("user_id", userId!);
      if (error) throw error;
      return (data ?? []).map((item) => item.skill as string);
    },
  });
}

export function useStartupOutreach(userId: string | undefined) {
  return useQuery({
    queryKey: ["startup-outreach", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("startup_outreach")
        .select("*")
        .eq("user_id", userId!)
        .order("score", { ascending: false });
      if (error) {
        if (isMissingTableError(error)) return { rows: [] as OutreachRow[], tableMissing: true };
        throw error;
      }
      return { rows: (data ?? []) as OutreachRow[], tableMissing: false };
    },
  });
}

/** Up to two founders per company: the people most likely to read cold email. */
const MAX_FOUNDERS = 2;
/** Someone hiring right now: ranks above most Discover scores when drafts are picked. */
const FRESH_ROLE_SCORE = 8;

export function useOutreachActions(userId: string | undefined) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["startup-outreach", userId] });
  // Supabase and function errors are plain objects: String() on them gives "[object Object]".
  const onError = (error: unknown) =>
    toast({ title: "That didn't work", description: getErrorMessage(error, "Try again in a moment."), variant: "destructive" });

  /** Founders from the YC page (cached server-side), best-guess emails, one outreach row each. */
  const queueStartup = async (startup: Startup, score: number, extra: Array<{ email: string }> = []) => {
    const { data, error } = await supabase.functions.invoke<{ founders: Founder[] }>("startup-founders", {
      body: { startup_id: startup.id },
    });
    if (error) throw error;
    const founders = (data?.founders ?? []).slice(0, MAX_FOUNDERS);
    const domain = startup.domain || domainFromWebsite(startup.website);
    const mx = await hasMx(domain);
    const base = {
      user_id: userId!,
      startup_id: startup.id,
      company_name: startup.name,
      company_website: startup.website,
      score,
      status: "queued",
    };
    const guesses = guessFounderEmails(
      founders.map((founder) => founder.name),
      { domain, teamSize: startup.team_size, hasMx: mx },
    );
    const rows: TablesInsert<"startup_outreach">[] = founders.map((founder, index) => ({
      ...base,
      founder_name: founder.name,
      founder_title: founder.title,
      linkedin_url: founder.linkedin_url,
      email: guesses[index].email,
      email_confidence: guesses[index].confidence,
    }));
    const known = new Set(rows.map((row) => row.email).filter(Boolean));
    // An address written in the job post is real: keep it next to the guesses.
    for (const contact of extra) {
      if (!known.has(contact.email)) rows.push({ ...base, founder_name: "", email: contact.email, email_confidence: "high" });
    }
    if (rows.length === 0) rows.push({ ...base, email_confidence: "low" });
    const { error: insertError } = await supabase.from("startup_outreach").insert(rows);
    if (insertError) throw insertError;
    return rows.length;
  };

  const queue = useMutation({
    mutationFn: ({ startup, score }: { startup: Startup; score: number }) => queueStartup(startup, score),
    onSuccess: invalidate,
    onError,
  });

  /**
   * From a fresh role: a YC company gets its founders looked up; anyone else is queued with the email from
   * the post (or none, to fill in).
   */
  const reachOut = useMutation({
    mutationFn: async (role: FreshRole) => {
      const { data, error } = await supabase
        .from("startups")
        .select(DISCOVER_COLUMNS)
        .ilike("name", role.company.replace(/[%_\\]/g, (char) => `\\${char}`))
        .limit(1);
      if (error && !isMissingTableError(error)) throw error;
      const extra = role.email ? [{ email: role.email }] : [];
      const match = data?.[0];
      if (match) return queueStartup({ ...match, founders: null, jobs: null } as Startup, FRESH_ROLE_SCORE, extra);
      const { error: insertError } = await supabase.from("startup_outreach").insert({
        user_id: userId!,
        startup_id: null,
        company_name: role.company,
        company_website: companySiteFromUrl(role.url),
        founder_name: "",
        email: role.email ?? "",
        email_confidence: role.email ? "high" : "low",
        score: FRESH_ROLE_SCORE,
        status: "queued",
      });
      if (insertError) throw insertError;
      return 1;
    },
    onSuccess: invalidate,
    onError,
  });

  /** Company-level skip from Discover: one row, no founder lookup. */
  const skip = useMutation({
    mutationFn: async ({ startup, score }: { startup: Startup; score: number }) => {
      const { error } = await supabase.from("startup_outreach").insert({
        user_id: userId!,
        startup_id: startup.id,
        company_name: startup.name,
        company_website: startup.website,
        score,
        status: "skipped",
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError,
  });

  const setStatus = useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: OutreachStatus }) => {
      const { error } = await supabase.from("startup_outreach").update({ status }).in("id", ids);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError,
  });

  /** An address the owner typed or confirmed counts as high confidence. */
  const updateContact = useMutation({
    mutationFn: async ({ id, founder_name, email }: { id: string; founder_name: string; email: string }) => {
      const { error } = await supabase
        .from("startup_outreach")
        .update({ founder_name: founder_name.trim(), email: email.trim().toLowerCase(), email_confidence: email.trim() ? "high" : "low" })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("startup_outreach").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError,
  });

  const addManual = useMutation({
    mutationFn: async (input: { company: string; website: string; founder: string; email: string }) => {
      const { error } = await supabase.from("startup_outreach").insert({
        user_id: userId!,
        startup_id: null,
        company_name: input.company.trim(),
        company_website: input.website.trim(),
        founder_name: input.founder.trim(),
        email: input.email.trim().toLowerCase(),
        email_confidence: input.email.trim() ? "high" : "low",
        status: "queued",
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError,
  });

  return { queue, reachOut, skip, setStatus, updateContact, remove, addManual };
}
