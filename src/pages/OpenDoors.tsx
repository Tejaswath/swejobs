import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Navigate, useSearchParams } from "react-router";

import { AppLayout } from "@/components/AppLayout";
import { ExploreLenses } from "@/components/explore/ExploreLenses";
import { OpenDoorList, type DoorMessageSent } from "@/components/outreach/OpenDoorList";
import { OutreachSegments } from "@/components/outreach/OutreachSegments";
import { useAuth } from "@/hooks/useAuth";
import { useOpenDoors } from "@/hooks/useOpenDoors";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { copyText } from "@/lib/clipboard";
import { getErrorMessage } from "@/lib/errors";
import { doorName, WEEKLY_MESSAGES } from "@/lib/openDoors";
import { getUserProfile } from "@/lib/profile";
import { followUpDate } from "@/lib/reachHuman";

export default function OpenDoors() {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const { rows, info, thisWeek, isLoading, error } = useOpenDoors(userId);
  const profileQuery = useQuery({
    queryKey: ["user-profile", userId],
    enabled: !!userId,
    queryFn: () => getUserProfile(supabase, userId!),
  });
  const profile = profileQuery.data ?? null;

  useEffect(() => {
    document.title = "Employers who hire juniors | SweJobs";
  }, []);

  const saveSent = useMutation({
    mutationFn: async ({ row, person, message }: DoorMessageSent) => {
      if (!userId) throw new Error("Sign in first");
      const company = doorName(row.door);
      const { data, error: personError } = await supabase
        .from("recruiters")
        .insert({ user_id: userId, name: person || `Someone at ${company}`, company, notes: `Advertised: ${row.door.titles[0] ?? "a junior role"}` })
        .select("id")
        .single();
      if (personError) throw personError;
      const { error: touchError } = await supabase
        .from("outreach_touches")
        .insert({ user_id: userId, recruiter_id: data.id, channel: "linkedin", message, follow_up_on: followUpDate(new Date()) });
      if (touchError) throw touchError;
      return company;
    },
    onSuccess: (company) => {
      void queryClient.invalidateQueries({ queryKey: ["recruiters", userId] });
      void queryClient.invalidateQueries({ queryKey: ["outreach-touches", userId] });
      toast({ title: `${company} is in People`, description: "You'll get a reminder in 5 working days." });
    },
    onError: (cause) => toast({ title: "Couldn't save", description: getErrorMessage(cause), variant: "destructive" }),
  });

  const copy = async (text: string) => {
    const done = await copyText(text);
    if (!done) toast({ title: "Couldn't copy", description: "Your browser blocked the clipboard. Select the text and copy it yourself.", variant: "destructive" });
    return done;
  };

  if (!loading && !user) return <Navigate to="/auth" replace />;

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
        <p className="mt-2 max-w-2xl text-meta text-muted-foreground">
          {info
            ? `${info.employers.length} employers advertised junior software roles in English in the last year. Only ${info.earlyAds} of ${info.adsRead.toLocaleString("en-US")} IT ads did, so write to them before the next one is out.`
            : "Employers who advertised junior software roles in English."}
        </p>
        <p className="mt-2 text-meta font-medium">
          {Math.min(thisWeek, WEEKLY_MESSAGES)} of {WEEKLY_MESSAGES} messages this week{thisWeek >= WEEKLY_MESSAGES ? ". Well done." : ""}
        </p>
        <div className="mt-4">
          {isLoading || profileQuery.isLoading ? (
            <p className="py-10 text-sm text-muted-foreground">Loading employers…</p>
          ) : error ? (
            <p className="py-6 text-sm text-danger">Couldn't load the list. {getErrorMessage(error)}</p>
          ) : (
            <OpenDoorList
              rows={rows}
              profile={{
                ownerName: profile?.full_name?.trim() || [profile?.first_name, profile?.last_name].filter(Boolean).join(" "),
                headline: profile?.headline ?? "",
                link: profile?.portfolio_url?.trim() || profile?.github_url?.trim() || profile?.linkedin_url?.trim() || "",
              }}
              saving={saveSent.isPending}
              initialOpen={searchParams.get("open")}
              onCopy={copy}
              onSent={(sent) => saveSent.mutate(sent)}
            />
          )}
        </div>
        <p className="mt-6 border-t border-border pt-4 text-micro text-muted-foreground">
          From every IT ad on Platsbanken between {info?.from ?? "…"} and {info?.to ?? "…"} (JobTech open data), read by SweJobs' own rules. They may
          not be hiring right now. SweJobs never sends anything for you.
        </p>
      </div>
    </AppLayout>
  );
}
