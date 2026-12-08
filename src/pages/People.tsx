import { useQuery } from "@tanstack/react-query";
import { Linkedin, Mail, Search, Send, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";

import { AppLayout } from "@/components/AppLayout";
import { PeopleSheet, type PeopleApplication } from "@/components/people/PeopleSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { useOutreachTouches, useRecruiters, type OutreachTouch } from "@/hooks/useOutreach";
import { supabase } from "@/integrations/supabase/client";
import { companyInitials } from "@/lib/avatar";
import { toLocalIsoDate } from "@/lib/outreach";
import { CONTACT_STATES, contactState, countByContactState, sameCompany, type ContactState } from "@/lib/people";
import { cn } from "@/lib/utils";

function formatDay(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

const STATE_PILL: Record<ContactState, string> = {
  due: "bg-warning-soft text-warning",
  waiting: "bg-muted text-muted-foreground",
  replied: "bg-success-soft text-success",
  new: "bg-brand-soft text-primary",
};

function stateLabel(state: ContactState, last: OutreachTouch | null): string {
  if (state === "due") return "Follow up now";
  if (state === "replied") return `Replied ${formatDay(last?.replied_at)}`;
  if (state === "waiting") return last?.follow_up_on ? `Follow up ${formatDay(last.follow_up_on)}` : "Waiting";
  return "Not contacted";
}

export default function People() {
  const { user, loading } = useAuth();
  const recruitersQuery = useRecruiters(user?.id);
  const touchesQuery = useOutreachTouches(user?.id);
  const [sheet, setSheet] = useState<{ application: PeopleApplication; contactId: string } | null>(null);
  const [filter, setFilter] = useState<ContactState | "all">("all");
  const [search, setSearch] = useState("");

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

  const rows = useMemo(() => {
    const touches = touchesQuery.data?.touches ?? [];
    const applications = applicationsQuery.data ?? [];
    const byId = new Map(applications.map((application) => [application.id, application]));
    const today = toLocalIsoDate(new Date());
    const order: Record<ContactState, number> = { due: 0, new: 1, waiting: 2, replied: 3 };
    return (recruitersQuery.data ?? [])
      .map((contact) => {
        const last: OutreachTouch | null = touches.find((touch) => touch.recruiter_id === contact.id) ?? null;
        const state = contactState(last, today);
        // The role you contacted them about, or else any application at their company.
        const application =
          (last?.application_id ? byId.get(last.application_id) : undefined) ??
          applications.find((item) => sameCompany(contact.company, item.company)) ??
          null;
        return { contact, last, state, application };
      })
      .sort((a, b) => order[a.state] - order[b.state] || a.contact.name.localeCompare(b.contact.name, "sv"));
  }, [applicationsQuery.data, recruitersQuery.data, touchesQuery.data]);

  const counts = useMemo(() => countByContactState(rows.map((row) => row.state)), [rows]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== "all" && row.state !== filter) return false;
      if (!needle) return true;
      return [row.contact.name, row.contact.company, row.contact.title, row.application?.job_title]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(needle));
    });
  }, [filter, rows, search]);

  if (!loading && !user) return <Navigate to="/auth" replace />;

  const isLoading = recruitersQuery.isLoading || touchesQuery.isLoading;

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">People</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {counts.due > 0
              ? `${counts.due} ${counts.due === 1 ? "person is" : "people are"} waiting on a follow-up from you.`
              : "Recruiters and engineers you've reached out to."}
          </p>
        </div>

        {rows.length > 0 ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="-mx-4 flex min-w-0 gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0" role="tablist" aria-label="Filter people">
              {CONTACT_STATES.map((state) => (
                <button
                  key={state.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === state.id}
                  onClick={() => setFilter(state.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors",
                    filter === state.id
                      ? "border-primary/30 bg-brand-soft font-medium text-primary"
                      : "border-border text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  {state.label}
                  <span className="text-xs tabular-nums opacity-70">{counts[state.id]}</span>
                </button>
              ))}
            </div>
            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search people"
                aria-label="Search people"
                className="pl-9"
              />
            </div>
          </div>
        ) : null}

        {isLoading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[0, 1, 2, 3].map((key) => (
              <div key={key} className="h-[116px] animate-pulse rounded-xl border border-border bg-card" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-16 text-center">
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-primary">
              <Users className="h-6 w-6" />
            </span>
            <p className="font-medium">No contacts yet</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              A short note to a recruiter after you apply helps you stand out. Open an application in your Pipeline to add someone.
            </p>
            <Button asChild className="mt-5">
              <Link to="/applications">Go to Pipeline</Link>
            </Button>
          </div>
        ) : visible.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
            Nobody matches this filter.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-label="People">
            {visible.map(({ contact, last, state, application }) => (
              <li key={contact.id} className="flex flex-col rounded-xl border border-border bg-card p-4 shadow-card">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground"
                  >
                    {companyInitials(contact.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{contact.name}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {[contact.title, contact.company].filter(Boolean).join(" at ")}
                    </p>
                  </div>
                  <span className={cn("shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", STATE_PILL[state])}>
                    {stateLabel(state, last)}
                  </span>
                </div>
                <div className="mt-4 flex items-center gap-2 border-t border-border/70 pt-3">
                  <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                    {application ? application.job_title : "No linked application"}
                    {last ? ` · contacted ${formatDay(last.sent_at)}` : ""}
                  </p>
                  {contact.email ? (
                    <Button asChild variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
                      <a href={`mailto:${contact.email}`} aria-label={`Email ${contact.name}`}>
                        <Mail className="h-4 w-4" />
                      </a>
                    </Button>
                  ) : null}
                  {contact.linkedin_url ? (
                    <Button asChild variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
                      <a href={contact.linkedin_url} target="_blank" rel="noopener noreferrer" aria-label={`${contact.name} on LinkedIn`}>
                        <Linkedin className="h-4 w-4" />
                      </a>
                    </Button>
                  ) : null}
                  {application ? (
                    <Button
                      size="sm"
                      variant={state === "due" ? "default" : "outline"}
                      className="h-8 gap-1.5"
                      onClick={() => setSheet({ application, contactId: contact.id })}
                    >
                      <Send className="h-3.5 w-3.5" />
                      {state === "due" ? "Follow up" : state === "new" ? "Draft message" : "Open"}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <PeopleSheet
        application={sheet?.application ?? null}
        contactId={sheet?.contactId}
        onOpenChange={(open) => !open && setSheet(null)}
      />
    </AppLayout>
  );
}
