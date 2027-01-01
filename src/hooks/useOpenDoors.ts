import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { useOutreachTouches, useRecruiters } from "@/hooks/useOutreach";
import { supabase } from "@/integrations/supabase/client";
import { loadOpenDoors, messagesThisWeek, rankDoors, type DoorRow } from "@/lib/openDoors";

/** The open-doors list, ranked by your default CV, with who you already wrote or applied to. */
export function useOpenDoors(userId: string | undefined) {
  const data = useQuery({ queryKey: ["open-doors"], staleTime: Infinity, queryFn: loadOpenDoors });
  const recruiters = useRecruiters(userId);
  const touches = useOutreachTouches(userId);
  const mine = useQuery({
    queryKey: ["open-doors-mine", userId],
    enabled: !!userId,
    queryFn: async () => {
      const [resume, applications] = await Promise.all([
        supabase.from("resume_versions").select("parsed_text").eq("user_id", userId!).eq("is_default", true).maybeSingle(),
        supabase.from("applications").select("company").eq("user_id", userId!),
      ]);
      if (resume.error) throw resume.error;
      if (applications.error) throw applications.error;
      return {
        resumeText: resume.data?.parsed_text ?? null,
        applied: (applications.data ?? []).map((row) => row.company).filter((company): company is string => !!company),
      };
    },
  });

  const rows = useMemo<DoorRow[]>(() => {
    if (!data.data || !mine.data || !recruiters.data) return [];
    const written = new Set((touches.data?.touches ?? []).map((touch) => touch.recruiter_id));
    const contacted = recruiters.data.filter((person) => written.has(person.id)).map((person) => person.company).filter((company): company is string => !!company);
    return rankDoors(data.data.employers, { ...mine.data, contacted, now: new Date() });
  }, [data.data, mine.data, recruiters.data, touches.data]);

  return {
    rows,
    info: data.data ?? null,
    thisWeek: messagesThisWeek((touches.data?.touches ?? []).map((touch) => touch.sent_at), new Date()),
    isLoading: data.isLoading || mine.isLoading || recruiters.isLoading,
    error: data.error ?? mine.error ?? recruiters.error,
  };
}
