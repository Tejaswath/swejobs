import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { isMissingTableError } from "@/lib/outreach";

export type Recruiter = Tables<"recruiters">;
export type OutreachTouch = Tables<"outreach_touches">;
export type EmailTemplate = Pick<Tables<"email_templates">, "id" | "name" | "subject" | "body">;

export function useRecruiters(userId: string | undefined) {
  return useQuery({
    queryKey: ["recruiters", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("recruiters")
        .select("*")
        .eq("user_id", userId!)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Recruiter[];
    },
  });
}

/** Touches, or `tableMissing: true` when the outreach_touches migration hasn't been applied yet. */
export function useOutreachTouches(userId: string | undefined) {
  return useQuery({
    queryKey: ["outreach-touches", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("outreach_touches")
        .select("*")
        .eq("user_id", userId!)
        .order("sent_at", { ascending: false });
      if (error) {
        if (isMissingTableError(error)) return { touches: [] as OutreachTouch[], tableMissing: true };
        throw error;
      }
      return { touches: (data ?? []) as OutreachTouch[], tableMissing: false };
    },
  });
}

export function useEmailTemplates(userId: string | undefined) {
  return useQuery({
    queryKey: ["email-templates", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("email_templates")
        .select("id, name, subject, body")
        .eq("user_id", userId!)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as EmailTemplate[];
    },
  });
}
