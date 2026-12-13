import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Linkedin, Mail, Search, Send, Users } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Navigate, useSearchParams } from "react-router-dom";

import { AppLayout } from "@/components/AppLayout";
import { ContactSheet } from "@/components/people/ContactSheet";
import { PeopleSheet, type PeopleApplication } from "@/components/people/PeopleSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useOutreachTouches, useRecruiters, type OutreachTouch } from "@/hooks/useOutreach";
import { supabase } from "@/integrations/supabase/client";
import { companyInitials } from "@/lib/avatar";
import { toLocalIsoDate } from "@/lib/outreach";
import {
  CONTACT_STATES,
  PEOPLE_FILTERS_FROM,
  contactState,
  countByContactState,
  parseLinkedInProfile,
  sameCompany,
  type ContactState,
} from "@/lib/people";
import { cn } from "@/lib/utils";
import { safeExternalHref } from "@/lib/safeUrl";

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

/** The same profile however it was pasted: lower case, no trailing slash. */
function profileKey(url: string | null | undefined): string | null {
  return url ? parseLinkedInProfile(url)?.url.toLowerCase().replace(/\/$/, "") ?? null : null;
}

function AddPersonForm({
  userId,
  existing,
  className,
}: {
  userId: string;
  existing: Array<{ name: string; linkedin_url: string | null }>;
  className?: string;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const profile = parseLinkedInProfile(url);
    if (!profile) {
      setError("Paste a LinkedIn profile link, like linkedin.com/in/name.");
      return;
    }
    const already = existing.find((person) => profileKey(person.linkedin_url) === profileKey(profile.url));
    if (already) {
      setError(`${already.name} is already in People.`);
      return;
    }
    setError(null);
    setSaving(true);
    const { error: insertError } = await supabase
      .from("recruiters")
      .insert({ user_id: userId, name: profile.name, linkedin_url: profile.url });
    setSaving(false);
    if (insertError) {
      toast({ title: "Couldn't add this person", description: insertError.message, variant: "destructive" });
      return;
    }
    setUrl("");
    toast({ title: `Added ${profile.name}` });
    void queryClient.invalidateQueries({ queryKey: ["recruiters", userId] });
  };

  return (
    <form onSubmit={submit} className={cn("w-full max-w-md text-left", className)} noValidate>
      <div className="flex gap-2">
        <Input
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            if (error) setError(null);
          }}
          placeholder="linkedin.com/in/…"
          aria-label="LinkedIn profile URL"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "add-person-error" : undefined}
          inputMode="url"
          autoComplete="off"
        />
        <Button type="submit" variant="outline" disabled={saving || !url.trim()}>
          Add person
        </Button>
      </div>
      {error ? (
        <p id="add-person-error" role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export default function People() {
  const { user, loading } = useAuth();
  const recruitersQuery = useRecruiters(user?.id);
  const touchesQuery = useOutreachTouches(user?.id);
  const [sheet, setSheet] = useState<{ application: PeopleApplication; contactId: string } | null>(null);
  const [filter, setFilter] = useState<ContactState | "all">("all");
  const [search, setSearch] = useState("");
  // ?contact=<id> opens that person's sheet (Today's follow-up reminders link here).
  const [searchParams, setSearchParams] = useSearchParams();
  const openContactId = searchParams.get("contact");
  const openContact = (id: string | null) =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id) next.set("contact", id);
        else next.delete("contact");
        return next;
      },
      { replace: true },
    );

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
          <h1 className="font-serif text-page">People</h1>
          {counts.due > 0 ? (
            <p className="mt-1 text-sm text-warning">
              {counts.due} follow-up{counts.due === 1 ? "" : "s"} due
            </p>
          ) : null}
        </div>

        {rows.length >= PEOPLE_FILTERS_FROM ? (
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
          <div className="space-y-2">
            {[0, 1, 2].map((key) => (
              <div key={key} className="h-16 animate-pulse rounded-lg bg-muted/60" />
            ))}
          </div>
        ) : recruitersQuery.isError ? (
          <p role="alert" className="rounded-xl border border-danger/30 px-6 py-6 text-sm text-danger">
            Couldn't load your people. Reload the page to try again.
          </p>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-16 text-center">
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-primary">
              <Users className="h-6 w-6" />
            </span>
            <p className="font-medium">No people yet</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Add people from LinkedIn with the extension, or paste a profile URL.
            </p>
            {user ? <AddPersonForm userId={user.id} existing={[]} className="mt-5" /> : null}
          </div>
        ) : visible.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
            Nobody matches this filter.
          </p>
        ) : (
          <ul className="divide-y divide-border/70 border-y border-border" aria-label="People">
            {visible.map(({ contact, last, state, application }) => (
              <li
                key={contact.id}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
              >
                <span
                  aria-hidden
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground"
                >
                  {companyInitials(contact.name)}
                </span>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => openContact(contact.id)}
                    className="block max-w-full truncate text-left text-sm font-medium hover:text-primary focus:outline-none focus-visible:underline"
                  >
                    {contact.name}
                  </button>
                  <p className="truncate text-xs text-muted-foreground">
                    {[contact.title, contact.company].filter(Boolean).join(" at ") || "No title yet"}
                    {application ? ` · ${application.job_title}` : ""}
                    {last ? ` · contacted ${formatDay(last.sent_at)}` : ""}
                  </p>
                </div>
                <span className={cn("shrink-0 justify-self-end whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", STATE_PILL[state])}>
                  {stateLabel(state, last)}
                </span>
                {contact.email || contact.linkedin_url || application ? (
                <div className="col-span-3 flex items-center justify-end gap-1 sm:col-span-1">
                  {contact.email ? (
                    <Button asChild variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
                      <a href={`mailto:${contact.email}`} aria-label={`Email ${contact.name}`}>
                        <Mail className="h-4 w-4" />
                      </a>
                    </Button>
                  ) : null}
                  {safeExternalHref(contact.linkedin_url) ? (
                    <Button asChild variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
                      <a href={safeExternalHref(contact.linkedin_url) ?? undefined} target="_blank" rel="noopener noreferrer" aria-label={`${contact.name} on LinkedIn`}>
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
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {!isLoading && rows.length > 0 && user ? <AddPersonForm userId={user.id} existing={rows.map((row) => row.contact)} /> : null}
      </div>
      <ContactSheet
        contact={rows.find((row) => row.contact.id === openContactId)?.contact ?? null}
        lastTouch={rows.find((row) => row.contact.id === openContactId)?.last ?? null}
        onOpenChange={(open) => !open && openContact(null)}
      />
      <PeopleSheet
        application={sheet?.application ?? null}
        contactId={sheet?.contactId}
        onOpenChange={(open) => !open && setSheet(null)}
      />
    </AppLayout>
  );
}
