import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Mail, Plus, RefreshCw, Rocket, Search, Settings2 } from "lucide-react";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";

import { AppLayout } from "@/components/AppLayout";
import { ExploreLenses } from "@/components/explore/ExploreLenses";
import { OutreachSegments } from "@/components/outreach/OutreachSegments";
import { OutreachSettingsSheet } from "@/components/outreach/OutreachSettingsSheet";
import { FreshRoleRow, OutreachCard } from "@/components/outreach/StartupCards";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useOutreachGmail } from "@/hooks/useOutreachGmail";
import { useFreshRoles } from "@/hooks/useFreshRoles";
import { useOutreachActions, useStartupOutreach, type OutreachRow, type OutreachStatus } from "@/hooks/useStartups";
import { supabase } from "@/integrations/supabase/client";
import { getErrorMessage } from "@/lib/errors";
import { gmailComposeUrl, gmailDraftUrl } from "@/lib/appsScript";
import { buildDraft, DEFAULT_TEMPLATE } from "@/lib/outreachDraft";
import { capRemaining, pickRowsToDraft } from "@/lib/outreachGenerate";
import { isNearby, mergeFreshRoles, type FreshRole } from "@/lib/freshRoles";
import { freshnessGroup } from "@/lib/jobListDisplay";
import { getUserProfile } from "@/lib/profile";
import { cn } from "@/lib/utils";

type Tab = "discover" | OutreachStatus;

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "discover", label: "Fresh" },
  { id: "queued", label: "Queued" },
  { id: "drafted", label: "Drafted" },
  { id: "sent", label: "Sent" },
  { id: "replied", label: "Replied" },
  { id: "skipped", label: "Skipped" },
  { id: "not_interested", label: "Not interested" },
];

const PAGE = 40;
const DISMISSED_KEY = "swejobs.outreach.fresh-dismissed";
const GROUP_LABELS = { today: "New today", week: "This week", earlier: "Earlier" } as const;

function loadDismissed(): Set<string> {
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}
const BATCH = 20;

function matches(needle: string, ...values: Array<string | null | undefined>): boolean {
  return !needle || values.some((value) => value?.toLowerCase().includes(needle));
}

function AddStartupDialog({ open, onOpenChange, onAdd }: { open: boolean; onOpenChange: (open: boolean) => void; onAdd: (input: { company: string; website: string; founder: string; email: string }) => Promise<unknown> }) {
  const [form, setForm] = useState({ company: "", website: "", founder: "", email: "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a startup</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!form.company.trim() || saving) return;
            setSaving(true);
            setError(null);
            try {
              await onAdd(form);
              // Only a saved startup clears the form; a failed one keeps what you typed.
              setForm({ company: "", website: "", founder: "", email: "" });
              onOpenChange(false);
            } catch (failure) {
              setError(`Couldn't add ${form.company.trim()}: ${getErrorMessage(failure)}`);
            } finally {
              setSaving(false);
            }
          }}
        >
          <Input value={form.company} onChange={set("company")} placeholder="Company" aria-label="Company" required />
          <Input value={form.website} onChange={set("website")} placeholder="Website" aria-label="Website" />
          <Input value={form.founder} onChange={set("founder")} placeholder="Founder" aria-label="Founder" />
          <Input value={form.email} onChange={set("email")} placeholder="Email" aria-label="Email" type="email" />
          {error ? (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="w-full" disabled={saving}>
            Add to queue
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Outreach() {
  const { user, loading } = useAuth();
  const [tab, setTab] = useState<Tab>("discover");
  const [search, setSearch] = useState("");
  const [nearby, setNearby] = useState(true);
  const [moreOpen, setMoreOpen] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(() => (typeof window === "undefined" ? new Set() : loadDismissed()));
  const [shown, setShown] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const freshQuery = useFreshRoles();
  const outreachQuery = useStartupOutreach(user?.id);
  const actions = useOutreachActions(user?.id);
  const { toast } = useToast();

  useEffect(() => {
    document.title = "Startups | SweJobs";
  }, []);
  useEffect(() => setShown(PAGE), [tab, search, nearby]);

  const rows = useMemo(() => outreachQuery.data?.rows ?? [], [outreachQuery.data]);
  const gmail = useOutreachGmail(user?.id, rows);
  const profileQuery = useQuery({
    queryKey: ["user-profile", user?.id],
    enabled: !!user && !gmail.connected,
    queryFn: () => getUserProfile(supabase, user!.id),
  });

  // Check Gmail for sent drafts and replies when the page opens (at most every 10 minutes).
  const { connected, syncIsDue, sync } = gmail;
  useEffect(() => {
    if (connected && rows.length && syncIsDue()) sync.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, rows.length]);

  const readyCount = useMemo(
    () => (gmail.settings ? pickRowsToDraft(rows, BATCH, capRemaining(rows, gmail.settings.daily_draft_cap, new Date())).length : 0),
    [gmail.settings, rows],
  );

  /** Without the script: one prefilled Gmail compose window (trackers still work when sent from there). */
  const composeHref = (row: OutreachRow) => {
    const profile = profileQuery.data;
    const draft = buildDraft({
      ...DEFAULT_TEMPLATE,
      vars: { first_name: row.founder_name.split(" ")[0] || "there", company: row.company_name, one_liner: "", role: "Software Engineer" },
      profile: {
        full_name: profile?.full_name ?? "",
        headline: profile?.headline ?? "",
        linkedin_url: profile?.linkedin_url ?? "",
        github_url: profile?.github_url ?? "",
        portfolio_url: profile?.portfolio_url ?? "",
      },
      pixelUrl: null,
    });
    return gmailComposeUrl(row.email, draft.subject, draft.text.replace(/ \(\)/g, ""));
  };
  const needle = search.trim().toLowerCase();

  // Newest first; companies you already reached and roles you skipped drop out.
  const discover = useMemo(() => {
    const taken = new Set(rows.map((row) => row.company_name.toLowerCase()));
    return mergeFreshRoles(freshQuery.data ?? [], { now: Date.now(), exclude: taken }).filter(
      (role) => !dismissed.has(role.id) && (!nearby || isNearby(role.location)),
    );
  }, [dismissed, freshQuery.data, nearby, rows]);

  const skipRole = (role: FreshRole) => {
    const next = new Set(dismissed).add(role.id);
    setDismissed(next);
    try {
      window.localStorage.setItem(DISMISSED_KEY, JSON.stringify([...next].slice(-500)));
    } catch {
      // Storage full or blocked: the skip still holds for this visit.
    }
  };

  const counts = useMemo(() => {
    const result = Object.fromEntries(TABS.map((item) => [item.id, 0])) as Record<Tab, number>;
    result.discover = discover.length;
    for (const row of rows) result[row.status as OutreachStatus] += 1;
    return result;
  }, [discover.length, rows]);

  // Fresh is always there; other statuses show as tabs only when they hold something (or are open).
  const shownTabs = TABS.filter((item) => item.id === "discover" || item.id === tab || counts[item.id] > 0);
  const moreTabs = TABS.filter((item) => !shownTabs.includes(item));

  const visibleDiscover = useMemo(
    () => discover.filter((role) => matches(needle, role.company, role.role, role.location)),
    [discover, needle],
  );
  const visibleRows = useMemo(
    () => rows.filter((row) => row.status === tab && matches(needle, row.company_name, row.founder_name, row.email)),
    [needle, rows, tab],
  );

  if (!loading && !user) return <Navigate to="/auth" replace />;

  const tableMissing = !!outreachQuery.data?.tableMissing;
  const reachingId = actions.reachOut.isPending ? (actions.reachOut.variables as FreshRole | undefined)?.id : undefined;
  const isLoading = tab === "discover" ? freshQuery.isLoading : outreachQuery.isLoading;
  const total = tab === "discover" ? visibleDiscover.length : visibleRows.length;

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="font-serif text-page">Explore</h1>
          <ExploreLenses current="startups" signedIn />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <OutreachSegments />
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="icon" onClick={() => setAdding(true)} aria-label="Add a startup" title="Add a startup">
              <Plus className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setSettingsOpen(true)} aria-label="Outreach settings" title="Settings">
              <Settings2 className="h-4 w-4" />
            </Button>
            {gmail.connected ? (
              readyCount ? (
                <Button size="sm" onClick={() => gmail.generate.mutate(BATCH)} disabled={gmail.generate.isPending}>
                  <Mail className="h-4 w-4" />
                  {`Generate ${readyCount} draft${readyCount === 1 ? "" : "s"}`}
                </Button>
              ) : null
            ) : (
              <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)} disabled={gmail.settingsLoading}>
                <Mail className="h-4 w-4" />
                Connect Gmail
              </Button>
            )}
          </div>
        </div>

        {tableMissing ? (
          <p className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning">
            Reach out needs a one-time database update (migration 20261210120000).
          </p>
        ) : null}
          <>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="-mx-4 flex min-w-0 gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:px-0" role="tablist" aria-label="Outreach status">
                {shownTabs.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === item.id}
                    onClick={() => setTab(item.id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors",
                      tab === item.id
                        ? "border-primary/30 bg-brand-soft font-medium text-primary"
                        : "border-border text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    {item.label}
                    <span className="text-xs tabular-nums opacity-70">{counts[item.id]}</span>
                  </button>
                ))}
                {moreTabs.length ? (
                  <Popover open={moreOpen} onOpenChange={setMoreOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        aria-label="More statuses"
                        className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        More <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-48 p-1">
                      {moreTabs.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setTab(item.id);
                            setMoreOpen(false);
                          }}
                          className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-accent"
                        >
                          {item.label}
                          <span className="font-mono text-xs text-muted-foreground">{counts[item.id]}</span>
                        </button>
                      ))}
                    </PopoverContent>
                  </Popover>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5 lg:w-72">
                {gmail.connected && (tab === "drafted" || tab === "sent") ? (
                  <Button variant="ghost" size="icon" onClick={() => gmail.sync.mutate()} disabled={gmail.sync.isPending} aria-label="Check Gmail now" title="Check Gmail">
                    <RefreshCw className={cn("h-4 w-4", gmail.sync.isPending && "animate-spin")} />
                  </Button>
                ) : null}
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" aria-label="Search outreach" className="pl-9" />
              </div>
              </div>
            </div>

            {tab === "discover" ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span aria-hidden>Where</span>
                <div role="group" aria-label="Where" className="inline-flex rounded-lg bg-muted p-0.5">
                  {([
                    { on: true, label: "Europe & remote" },
                    { on: false, label: "Anywhere" },
                  ] as const).map((option) => (
                    <button
                      key={option.label}
                      type="button"
                      aria-pressed={nearby === option.on}
                      onClick={() => setNearby(option.on)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                        nearby === option.on ? "bg-card text-foreground shadow-card" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {isLoading ? (
              <div className="space-y-2" aria-busy>
                {Array.from({ length: 6 }, (_, index) => (
                  <div key={index} className="h-14 animate-pulse rounded-lg bg-muted/60" />
                ))}
              </div>
            ) : total === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-border px-6 py-14 text-center">
                <Rocket className="mb-3 h-7 w-7 text-muted-foreground" />
                <p className="font-medium">
                  {tab === "discover" ? (freshQuery.isError ? "Couldn't reach Hacker News" : "Nothing fresh right now") : "Nothing here yet"}
                </p>
                {tab === "discover" && freshQuery.isError ? (
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => void freshQuery.refetch()}>
                    Try again
                  </Button>
                ) : null}
              </div>
            ) : tab === "discover" ? (
              <ul className="overflow-hidden rounded-xl border border-border bg-card shadow-card" aria-label="Fresh roles">
                {visibleDiscover.slice(0, shown).map((role, index, list) => {
                  const group = freshnessGroup(new Date(role.postedAt).toISOString());
                  const header = index === 0 || freshnessGroup(new Date(list[index - 1].postedAt).toISOString()) !== group;
                  return (
                    <Fragment key={role.id}>
                      {header ? (
                        <li className="border-b border-border/60 bg-muted/40 px-4 py-1.5 text-2xs font-semibold text-muted-foreground">
                          {GROUP_LABELS[group]}
                        </li>
                      ) : null}
                      <FreshRoleRow
                        role={role}
                        reaching={reachingId === role.id}
                        canReachOut={!tableMissing}
                        onReachOut={() => actions.reachOut.mutate(role, { onSuccess: () => toast({ title: `${role.company} queued` }) })}
                        onSkip={() => skipRole(role)}
                      />
                    </Fragment>
                  );
                })}
              </ul>
            ) : (
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Contacts">
                {visibleRows.slice(0, shown).map((row: OutreachRow) => (
                  <OutreachCard
                    key={row.id}
                    row={row}
                    onSave={(founder_name, email) => actions.updateContact.mutate({ id: row.id, founder_name, email })}
                    onStatus={(status) => actions.setStatus.mutate({ ids: [row.id], status })}
                    onRemove={() => actions.remove.mutate(row.id)}
                    extraAction={
                      row.status === "drafted" && row.gmail_message_id ? (
                        <Button asChild size="sm" variant="outline">
                          <a href={gmailDraftUrl(row.gmail_message_id, gmail.gmailAccount)} target="_blank" rel="noopener noreferrer">
                            Open draft
                          </a>
                        </Button>
                      ) : row.status === "queued" && !gmail.connected && row.email ? (
                        <Button asChild size="sm" variant="outline">
                          <a href={composeHref(row)} target="_blank" rel="noopener noreferrer">
                            Open in Gmail
                          </a>
                        </Button>
                      ) : null
                    }
                  />
                ))}
              </ul>
            )}

            {total > shown ? (
              <div className="flex justify-center">
                <Button variant="outline" onClick={() => setShown((value) => value + PAGE)}>
                  Show more ({total - shown})
                </Button>
              </div>
            ) : null}
          </>
      </div>
      <AddStartupDialog open={adding} onOpenChange={setAdding} onAdd={(input) => actions.addManual.mutateAsync(input)} />
      {user ? (
        <OutreachSettingsSheet
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          userId={user.id}
          settings={gmail.settings}
          onSave={(patch) => gmail.saveSettings.mutateAsync(patch)}
        />
      ) : null}
    </AppLayout>
  );
}
