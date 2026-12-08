import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";

import { AppLayout } from "@/components/AppLayout";
import { PeopleSheet, type PeopleApplication } from "@/components/people/PeopleSheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useOutreachTouches, useRecruiters, type OutreachTouch } from "@/hooks/useOutreach";
import { supabase } from "@/integrations/supabase/client";
import { toLocalIsoDate } from "@/lib/outreach";
import { cn } from "@/lib/utils";

function formatDay(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function People() {
  const { user, loading } = useAuth();
  const recruitersQuery = useRecruiters(user?.id);
  const touchesQuery = useOutreachTouches(user?.id);
  const [sheetApplication, setSheetApplication] = useState<PeopleApplication | null>(null);

  useEffect(() => {
    document.title = "People | SweJobs";
  }, []);

  const applicationsQuery = useQuery({
    queryKey: ["people-applications", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("applications")
        .select("id, company, job_title")
        .eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []) as PeopleApplication[];
    },
  });

  const applicationsById = useMemo(
    () => new Map((applicationsQuery.data ?? []).map((application) => [application.id, application])),
    [applicationsQuery.data],
  );

  const rows = useMemo(() => {
    const touches = touchesQuery.data?.touches ?? [];
    const today = toLocalIsoDate(new Date());
    return (recruitersQuery.data ?? [])
      .map((contact) => {
        const last: OutreachTouch | null = touches.find((touch) => touch.recruiter_id === contact.id) ?? null;
        const due = !!last && !last.replied_at && !!last.follow_up_on && last.follow_up_on <= today;
        const application = last?.application_id ? applicationsById.get(last.application_id) ?? null : null;
        return { contact, last, due, application };
      })
      .sort((a, b) => Number(b.due) - Number(a.due));
  }, [applicationsById, recruitersQuery.data, touchesQuery.data]);

  if (!loading && !user) return <Navigate to="/auth" replace />;

  const dueCount = rows.filter((row) => row.due).length;

  return (
    <AppLayout>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">People</h1>
          <p className="text-sm text-muted-foreground">
            Recruiters and engineers you&apos;ve reached out to. Add people from an application in your{" "}
            <Link to="/applications" className="text-primary underline-offset-2 hover:underline">
              Pipeline
            </Link>
            .
          </p>
        </div>

        {dueCount > 0 ? (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
            {dueCount} follow-up{dueCount === 1 ? "" : "s"} due.
          </p>
        ) : null}

        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/60 py-14 text-center">
            <Users className="mb-3 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium">No contacts yet</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Open an application in your Pipeline and choose People to add someone and draft a message.
            </p>
          </div>
        ) : (
          <ul className="space-y-1.5">
            {rows.map(({ contact, last, due, application }) => (
              <li
                key={contact.id}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3",
                  due ? "border-amber-500/40 bg-amber-500/5" : "border-border/50 bg-card/40",
                )}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">{contact.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {[contact.title, contact.company].filter(Boolean).join(" · ")}
                    {application ? ` · ${application.job_title}` : ""}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {!last
                      ? "Not contacted yet"
                      : last.replied_at
                        ? `Replied ${formatDay(last.replied_at)}`
                        : `Contacted ${formatDay(last.sent_at)}${last.follow_up_on ? ` · follow up ${due ? "now" : formatDay(last.follow_up_on)}` : ""}`}
                  </p>
                </div>
                {application ? (
                  <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setSheetApplication(application)}>
                    Open
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
      <PeopleSheet application={sheetApplication} onOpenChange={(open) => !open && setSheetApplication(null)} />
    </AppLayout>
  );
}
