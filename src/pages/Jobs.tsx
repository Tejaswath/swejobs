import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { applyHref, applyLink } from "@/lib/applyLink";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useHiddenJobs } from "@/hooks/useHiddenJobs";
import { type QuickActionJob, useJobQuickActions } from "@/hooks/useJobQuickActions";
import { useTaste } from "@/hooks/useTaste";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { AppLayout } from "@/components/AppLayout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ResumeUploadDialog } from "@/components/resumes/ResumeUploadDialog";
import { ApplyPromptBar } from "@/components/jobs/ApplyPromptBar";
import { JobListCard } from "@/components/jobs/JobListCard";
import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { JobKeyFacts } from "@/components/jobs/JobKeyFacts";
import { JobFlagTags } from "@/components/jobs/JobFlagTags";
import { useRoleCounts } from "@/hooks/useRoleCounts";
import { exploreCountLabel } from "@/lib/roleCounts";
import { publicBoardVia } from "@/lib/publicBoards";
import { AddToCalendar } from "@/components/jobs/JobTimingStrip";
import { deadlineCalendarEvent } from "@/lib/calendar";
import { stackFromTags } from "@/lib/jobStack";
import { markAsked, recordPostingOpen, takeEligiblePrompt, type PendingApply } from "@/lib/applyPrompt";
import {
  DEFAULT_VIEW_PREFS,
  activeFilterChips,
  addSeen,
  loadSeen,
  loadViewPrefs,
  saveViewPrefs,
  type ExploreViewPrefs,
  type FilterChip,
} from "@/lib/exploreViewState";
import {
  MapPin,
  ChevronLeft,
  ChevronRight,
  Building,
  X,
  Star,
  Search,
  SlidersHorizontal,
  ChevronsUpDown,
  Bookmark,
  CheckCircle2,
  FileUp,
  RotateCcw,
  FileText,
  EyeOff,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";
import { Link, useSearchParams } from "react-router-dom";
import {
  companyDisplayName,
  findCompanyRegistryEntry,
  normalizeCompanyKey,
  providerLabel,
} from "@/lib/companyRegistry";
import { TranslatableDescription } from "@/components/jobs/TranslatableDescription";
import { eligibilityNote, experienceLabel, experienceTierFromRow, joinLabels } from "@/lib/experienceTier";
import { CountryChips } from "@/components/jobs/CountryChips";
import { CompanyChips } from "@/components/jobs/CompanyChips";
import { loadCompanyScope, passesCompanyScope, saveCompanyScope, sectorLabel, targetCompanyFor, type CompanyScope } from "@/lib/targetCompanies";
import { jobCountry, loadCountries, saveCountries, type CountryCode } from "@/lib/jobCountry";
import { compareForOwner, selectTopPicks } from "@/lib/ownerRanking";
import { jobVisa } from "@/lib/visaTier";
import { ApplyButton, PrepareWithClaudeButton } from "@/components/jobs/ApplyKit";
import { LikeButton } from "@/components/jobs/LikeButton";
import { ReachHumanCard } from "@/components/jobs/ReachHumanCard";
import { TopPicks } from "@/components/jobs/TopPicks";
import { topPick } from "@/lib/topPick";
import { JOBS_DETAIL_COLUMNS, JOBS_LIST_COLUMNS, JOBS_LIST_STALE_MS } from "@/lib/jobQueries";
import { FitIndicator } from "@/components/jobs/FitIndicator";
import { buildSweJobsApplication } from "@/lib/applications";
import { jobRecordToAtsKeywordInput, matchResumeToJob, type AtsScanResult } from "@/lib/ats";
import {
  POSTED_WITHIN_OPTIONS,
  jobDisplayTitle,
  listCareerLabel,
  freshnessGroup,
  passesPostedWithin,
  postedAgeShort,
} from "@/lib/jobListDisplay";
import type { PostedWithin } from "@/lib/jobListDisplay";
import {
  boolValue,
  earlyCareerBucket,
  effectiveCareerStage,
  hasSeniorRoleSignal,
  isGraduateTraineeCandidate as contractIsGraduateTraineeCandidate,
  jobPassesLens,
  numberValue,
} from "@/lib/jobEligibility";
import { suitabilityScore } from "@/lib/jobRanking";
import {
  aggregatePersonalFeedbackDelta,
  profileHeadlineBoost,
  profileLocationBoost,
} from "@/lib/personalRanking";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 25;
// Every role you can apply to fits in one fetch (about 500 rows, under 50 KB gzipped); counts stay honest.
const LIST_FETCH_LIMIT = 1000;

type Lens = "high_signal" | "broad" | "graduate_trainee";
type JobSort = "relevance" | "deadline" | "newest" | "ats_desc";
type SearchFallbackMode = "none" | "show_swedish" | "show_experience" | "show_both" | "show_both_best_matches";
type DeadlineFocus = "none" | "today" | "week" | "upcoming";

export function normalizeLensParam(value: string | null): Lens {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "graduate" || normalized === "graduate-trainee") return "graduate_trainee";
  if (normalized === "high-signal") return "high_signal";
  if (normalized === "for-you") return "broad";
  if (normalized === "broad" || normalized === "graduate_trainee" || normalized === "high_signal") {
    return normalized;
  }
  return "broad";
}

function normalizeLanguageParam(value: string | null): "all" | "en" | "sv" | "mixed" {
  return value === "en" || value === "sv" || value === "mixed" ? value : "all";
}

const LENSES: Array<{ id: Lens; label: string; description: string }> = [
  { id: "high_signal", label: "High Signal", description: "ATS-first, high-confidence relevant roles" },
  { id: "broad", label: "For You", description: "ATS plus useful JobTech discovery, ranked for fit" },
  { id: "graduate_trainee", label: "Graduate / Trainee", description: "Early-career and program roles" },
];

const JOB_SORT_OPTIONS: Array<{ id: JobSort; label: string }> = [
  { id: "newest", label: "Newest first" },
  { id: "relevance", label: "Best match" },
  { id: "ats_desc", label: "Resume match" },
  { id: "deadline", label: "Closing soon" },
];

const FRESHNESS_LABELS = { today: "New today", week: "This week", earlier: "Earlier" } as const;

/** Reads a text column from a loosely typed job row ("" and null become null). */
function textField(row: unknown, key: string): string | null {
  const value = row && typeof row === "object" ? (row as Record<string, unknown>)[key] : null;
  return value == null || value === "" ? null : String(value);
}

const TIER_RANK: Record<string, number> = { A: 0, B: 1, C: 2, unknown: 3 };
const EARLY_CAREER_LABELS = {
  confirmed_graduate: "confirmed graduate",
  junior: "junior",
  unknown_possible: "experience unspecified",
  stretch: "stretch",
} as const;

function normalizeCompanyName(value: string | null | undefined): string {
  return normalizeCompanyKey(value);
}

function langRank(lang: string | null | undefined): number {
  if (lang === "en") return 2;
  if (lang === "mixed") return 1;
  return 0;
}

function timeValue(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeDedupeValue(value: unknown): string {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9åäö]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function semanticJobDedupeKey(job: {
  headline?: unknown;
  headline_en?: unknown;
  employer_name?: unknown;
  company_canonical?: unknown;
  source_url?: unknown;
}): string {
  const company = normalizeCompanyName(String(job.company_canonical || job.employer_name || ""));
  const title = normalizeDedupeValue(job.headline || job.headline_en);
  if (company && title) return `${company}::${title}`;
  return normalizeDedupeValue(job.source_url);
}

function duplicateCandidateScore(job: {
  is_direct_company_source?: unknown;
  source_kind?: unknown;
  company_tier?: unknown;
  relevance_score?: unknown;
  published_at?: unknown;
  application_deadline?: unknown;
  source_url?: unknown;
}): number {
  let score = 0;
  if (boolValue(job.is_direct_company_source)) score += 10_000_000;
  if (String(job.source_kind || "").toLowerCase() === "direct_company_ats") score += 10_000_000;
  const tierRank = TIER_RANK[String(job.company_tier || "unknown")] ?? 3;
  score += (4 - tierRank) * 100_000;
  score += numberValue(job.relevance_score) * 1_000;
  score += Math.min(999, Math.floor(timeValue(String(job.published_at || "")) / 86_400_000));
  if (job.application_deadline) score += 100;
  if (job.source_url) score += 10;
  return score;
}

function effectiveConsultancyFlag(job: { consultancy_flag?: unknown; is_direct_company_source?: unknown }): boolean {
  return boolValue(job.consultancy_flag) && !boolValue(job.is_direct_company_source);
}

function yearsValue(value: unknown): number {
  if (value === null || value === undefined) return 999;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 999;
  return parsed;
}

function careerStageAdjustment(stage: string): number {
  if (["graduate", "trainee", "junior"].includes(stage)) return 18;
  if (["senior", "lead", "staff", "principal"].includes(stage)) return -60;
  return 0;
}

function fallbackDescription(mode: SearchFallbackMode): string {
  if (mode === "show_swedish") return "Showing matches that require Swedish for this search.";
  if (mode === "show_experience") return "Showing matches that may require 3+ years for this search.";
  if (mode === "show_both") return "Showing matches that require Swedish and/or 3+ years for this search.";
  if (mode === "show_both_best_matches") return "Showing best-match results with suppression toggles relaxed for this search.";
  return "";
}

function atsBadgeClass(score: number) {
  if (score >= 60) return "border-success/30 bg-success-soft text-success";
  if (score >= 35) return "border-warning/30 bg-warning-soft text-warning";
  if (score >= 15) return "border-warning/30 bg-warning-soft text-warning";
  return "border-danger/20 text-danger";
}

type SeniorSignalContext = {
  headline?: string | null;
  career_stage?: unknown;
  career_stage_confidence?: unknown;
  years_required_min?: unknown;
  reason_codes?: unknown;
};

// Exported for the focused lens regression test.
// eslint-disable-next-line react-refresh/only-export-components
export function isGraduateTraineeCandidate(context: SeniorSignalContext & { is_grad_program?: unknown }): boolean {
  return contractIsGraduateTraineeCandidate(context);
}

const FRESHNESS_ORDER = { today: 0, week: 1, earlier: 2 } as const;

function requiresThreePlusYears(job: {
  headline?: string | null;
  career_stage?: unknown;
  career_stage_confidence?: unknown;
  years_required_min?: unknown;
  reason_codes?: unknown;
}): boolean {
  if (hasSeniorRoleSignal(job)) return true;
  const years = numberValue(job.years_required_min, -1);
  if (years >= 3) return true;
  if (!Array.isArray(job.reason_codes)) return false;
  return job.reason_codes.some((value) => String(value).toLowerCase() === "years_required_3plus");
}

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDisplayDate(value: string | null | undefined): string {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-SE", { year: "numeric", month: "short", day: "numeric" });
}

function languageLabel(value: string | null | undefined): string {
  if (value === "en") return "English";
  if (value === "sv") return "Swedish";
  if (value === "mixed") return "English & Swedish";
  return "Language not listed";
}

function pluralizeJobs(count: number): string {
  return `${count.toLocaleString()} ${count === 1 ? "job" : "jobs"}`;
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function endOfCurrentWeek(date: Date): Date {
  const dayIndexMondayZero = (date.getDay() + 6) % 7;
  const end = startOfLocalDay(date);
  end.setDate(end.getDate() + (6 - dayIndexMondayZero));
  return end;
}

type TrackTarget = {
  jobId: number;
  company: string;
  title: string;
  url: string | null;
  employerName?: string | null;
  roleFamily?: string | null;
};

export default function Jobs() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    document.title = "Explore Jobs | SweJobs";
  }, []);

  const lensParam = searchParams.get("lens");
  const [savedPrefs] = useState<Partial<ExploreViewPrefs>>(() =>
    typeof window === "undefined"
      ? {}
      : loadViewPrefs(window.localStorage, {
          sorts: JOB_SORT_OPTIONS.map((option) => option.id),
          lenses: ["high_signal", "broad", "graduate_trainee"],
        }),
  );
  const [lens, setLens] = useState<Lens>(() => normalizeLensParam(lensParam));
  const [search, setSearch] = useState(() => searchParams.get("q") ?? searchParams.get("search") ?? "");
  const [lang, setLang] = useState(() =>
    normalizeLanguageParam(searchParams.get("language") ?? searchParams.get("lang")),
  );
  const [remoteOnly, setRemoteOnly] = useState(
    () => searchParams.get("remote") === "true" || searchParams.get("remote") === "1",
  );
  const [hideSwedishRequired, setHideSwedishRequired] = useState(savedPrefs.hideSwedishRequired ?? true);
  const [hideCitizenshipRestricted, setHideCitizenshipRestricted] = useState(savedPrefs.hideCitizenshipRestricted ?? true);
  const [hideThreePlusYears, setHideThreePlusYears] = useState(savedPrefs.hideThreePlusYears ?? true);
  const [hideConsultancies, setHideConsultancies] = useState(savedPrefs.hideConsultancies ?? true);
  const [confirmedGraduateOnly, setConfirmedGraduateOnly] = useState(
    () => searchParams.get("confirmed") === "true" || searchParams.get("confirmed") === "1",
  );
  const [includeJobtechInHighSignal, setIncludeJobtechInHighSignal] = useState(
    () => searchParams.get("jobtech") === "1",
  );
  const [sortBy, setSortBy] = useState<JobSort>((savedPrefs.sortBy as JobSort | undefined) ?? (DEFAULT_VIEW_PREFS.sortBy as JobSort));
  const [postedWithin, setPostedWithin] = useState<PostedWithin>(savedPrefs.postedWithin ?? DEFAULT_VIEW_PREFS.postedWithin);
  const [hideSeen, setHideSeen] = useState(savedPrefs.hideSeen ?? false);
  const [countries, setCountries] = useState<CountryCode[]>(() =>
    typeof window === "undefined" ? ["SE", "DK", "NO", "FI"] : loadCountries(window.localStorage),
  );
  const changeCountries = useCallback((next: CountryCode[]) => {
    setCountries(next);
    setPage(0);
    if (typeof window !== "undefined") saveCountries(window.localStorage, next);
  }, []);
  const [companyScope, setCompanyScope] = useState<CompanyScope>(() =>
    typeof window === "undefined" ? { mine: false, sectors: [] } : loadCompanyScope(window.localStorage),
  );
  const changeCompanyScope = useCallback((next: CompanyScope) => {
    setCompanyScope(next);
    setPage(0);
    if (typeof window !== "undefined") saveCompanyScope(window.localStorage, next);
  }, []);
  const [seenJobIds, setSeenJobIds] = useState<Set<number>>(() =>
    typeof window === "undefined" ? new Set() : loadSeen(window.localStorage),
  );
  // Jobs seen before this visit (or before "Hide seen" was switched on). Jobs opened now stay listed, dimmed,
  // so the list doesn't shift under keyboard navigation.
  const [seenSnapshot, setSeenSnapshot] = useState<Set<number>>(seenJobIds);
  const [selectedAtsResumeId, setSelectedAtsResumeId] = useState<string>("auto");
  const [resumeUploadOpen, setResumeUploadOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(-1);
  const { hiddenIds: hiddenJobIds, hide: hideJobId, clear: clearHiddenJobs } = useHiddenJobs();
  const quickActions = useJobQuickActions();
  const { taste, likedIds, toggleLike } = useTaste();
  const [applyPrompt, setApplyPrompt] = useState<PendingApply | null>(null);
  const [reachNudgeId, setReachNudgeId] = useState<number | null>(null);
  const [tipDismissed, setTipDismissed] = useState(
    () => typeof window !== "undefined" && window.localStorage.getItem("swejobs.explore.tip-dismissed") === "true",
  );
  const syncingFromUrlRef = useRef(false);
  const debouncedSearch = useDebouncedValue(search, 275);
  const isSearchPending = search.trim() !== debouncedSearch.trim();
  const deadlineFocus: DeadlineFocus =
    searchParams.get("deadline") === "today"
      ? "today"
      : searchParams.get("deadline") === "week"
        ? "week"
        : searchParams.get("deadline") === "upcoming"
          ? "upcoming"
          : "none";

  const listRef = useRef<HTMLDivElement>(null);
  const descriptionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    syncingFromUrlRef.current = true;
    setLens(normalizeLensParam(lensParam));
    setSearch(searchParams.get("q") ?? searchParams.get("search") ?? "");
    setLang(normalizeLanguageParam(searchParams.get("language") ?? searchParams.get("lang")));
    setRemoteOnly(searchParams.get("remote") === "true" || searchParams.get("remote") === "1");
    setConfirmedGraduateOnly(
      searchParams.get("confirmed") === "true" || searchParams.get("confirmed") === "1",
    );
    setPage(0);
    Promise.resolve().then(() => {
      syncingFromUrlRef.current = false;
    });
  }, [lensParam, searchParams]);

  useEffect(() => {
    const selectedParam = searchParams.get("selected");
    if (selectedParam) {
      const id = Number(selectedParam);
      if (Number.isFinite(id)) {
        setSelectedId(id);
        const next = new URLSearchParams(searchParams);
        next.delete("selected");
        setSearchParams(next, { replace: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (syncingFromUrlRef.current) return;
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("search");
      next.delete("lang");
      if (search.trim()) next.set("q", search.trim());
      else next.delete("q");
      if (lang !== "all") next.set("language", lang);
      else next.delete("language");
      if (remoteOnly) next.set("remote", "true");
      else next.delete("remote");
      if (confirmedGraduateOnly) next.set("confirmed", "true");
      else next.delete("confirmed");
      return next.toString() === current.toString() ? current : next;
    }, { replace: true });
  }, [confirmedGraduateOnly, lang, remoteOnly, search, setSearchParams]);

  const restoredUrlPrefsRef = useRef(false);
  useEffect(() => {
    if (restoredUrlPrefsRef.current) return;
    restoredUrlPrefsRef.current = true;
    const urlKeys = ["lens", "lang", "language", "remote", "confirmed", "q", "search"];
    if (urlKeys.some((key) => searchParams.has(key))) return;
    const restore: Record<string, string> = {};
    if (savedPrefs.lens && savedPrefs.lens !== "broad") restore.lens = savedPrefs.lens;
    if (savedPrefs.lang && savedPrefs.lang !== "all") restore.language = savedPrefs.lang;
    if (savedPrefs.remoteOnly) restore.remote = "true";
    if (savedPrefs.confirmedGraduateOnly) restore.confirmed = "true";
    if (Object.keys(restore).length === 0) return;
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(restore)) next.set(key, value);
        return next;
      },
      { replace: true },
    );
  }, [savedPrefs, searchParams, setSearchParams]);

  const currentPrefs: ExploreViewPrefs = useMemo(
    () => ({
      sortBy,
      lens,
      lang,
      remoteOnly,
      hideSwedishRequired,
      hideCitizenshipRestricted,
      hideThreePlusYears,
      hideConsultancies,
      confirmedGraduateOnly,
      postedWithin,
      hideSeen,
    }),
    [
      sortBy,
      lens,
      lang,
      remoteOnly,
      hideSwedishRequired,
      hideCitizenshipRestricted,
      hideThreePlusYears,
      hideConsultancies,
      confirmedGraduateOnly,
      postedWithin,
      hideSeen,
    ],
  );

  useEffect(() => {
    if (typeof window === "undefined" || !restoredUrlPrefsRef.current) return;
    saveViewPrefs(window.localStorage, currentPrefs);
  }, [currentPrefs]);

  useEffect(() => {
    if (selectedId == null || typeof window === "undefined") return;
    setSeenJobIds(addSeen(window.localStorage, selectedId));
  }, [selectedId]);

  const toggleHideSeen = (next: boolean) => {
    if (next) setSeenSnapshot(new Set(seenJobIds));
    setHideSeen(next);
    setPage(0);
  };

  const filterChips: FilterChip[] = activeFilterChips(currentPrefs, search);

  const clearChip = (id: FilterChip["id"]) => {
    switch (id) {
      case "search":
        setSearch("");
        break;
      case "lang":
        setLang("all");
        break;
      case "remoteOnly":
        setRemoteOnly(false);
        break;
      case "postedWithin":
        setPostedWithin(DEFAULT_VIEW_PREFS.postedWithin);
        break;
      case "confirmedGraduateOnly":
        setConfirmedGraduateOnly(false);
        break;
      case "hideSeen":
        setHideSeen(false);
        break;
      case "hideThreePlusYears":
        setHideThreePlusYears(true);
        break;
      case "hideConsultancies":
        setHideConsultancies(true);
        break;
      case "hideSwedishRequired":
        setHideSwedishRequired(true);
        break;
      case "hideCitizenshipRestricted":
        setHideCitizenshipRestricted(true);
        break;
      default:
        break;
    }
    setPage(0);
  };

  const clearChips = () => {
    for (const chip of filterChips) clearChip(chip.id);
  };

  const selectLens = (nextLens: Lens) => {
    setLens(nextLens);
    setPage(0);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (nextLens === "broad") {
        next.delete("lens");
      } else {
        next.set("lens", nextLens);
      }
      return next;
    });
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (searchParams.get("jobtech") === "1") return;
    const saved = window.localStorage.getItem("swejobs.high-signal.include-jobtech");
    setIncludeJobtechInHighSignal(saved === "true");
  }, [searchParams]);

  const { data: watchedCompanies } = useQuery({
    queryKey: ["watched-companies", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("watched_companies")
        .select("employer_name")
        .eq("user_id", user!.id);
      if (error) throw error;
      return data ?? [];
    },
  });

  const watchedSet = useMemo(() => {
    const names = watchedCompanies?.map((item) => normalizeCompanyName(item.employer_name)) ?? [];
    return new Set(names.filter(Boolean));
  }, [watchedCompanies]);

  const { data: userProfile } = useQuery({
    queryKey: ["user-profile-ranking", user?.id],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_profile")
        .select("location, headline")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: userRankingState } = useQuery({
    queryKey: ["user-ranking-state", user?.id],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_ranking_state")
        .select(
          "high_signal_score_delta,preferred_companies,demoted_companies,preferred_role_families,demoted_role_families",
        )
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const pushFeedbackEvent = async (payload: {
    signalType: "apply" | "save" | "follow_company" | "hide" | "skip";
    jobId: number;
    employerName?: string | null;
    roleFamily?: string | null;
    sourceUrl?: string | null;
  }) => {
    if (!user) return;
    const jobExternalKey = payload.sourceUrl?.trim() || `job:${payload.jobId}`;
    const { error } = await supabase.from("job_feedback_events").insert({
      user_id: user.id,
      job_id: payload.jobId,
      job_external_key: jobExternalKey,
      signal_type: payload.signalType,
      employer_name: payload.employerName ?? null,
      role_family: payload.roleFamily ?? null,
    });
    if (error) {
      console.warn("job_feedback_events insert failed", error.message);
    }
  };

  const {
    data: rawJobsData,
    isLoading,
    isFetching,
    error: jobsError,
    refetch: refetchJobs,
  } = useQuery({
    queryKey: ["jobs-v3", lens, includeJobtechInHighSignal, debouncedSearch, lang, remoteOnly, deadlineFocus],
    staleTime: JOBS_LIST_STALE_MS,
    placeholderData: (previous) => previous,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const normalizedSearchTerm = debouncedSearch.trim();
      const today = new Date();
      const todayIso = formatLocalDate(today);
      const weekEndIso = formatLocalDate(endOfCurrentWeek(today));
      const useHighSignalFeedJoin = lens === "high_signal" && !includeJobtechInHighSignal;
      const feedSelect = useHighSignalFeedJoin
        ? "source_feed_registry!inner(quality_band,high_signal_eligible,enabled)"
        : "source_feed_registry(quality_band,high_signal_eligible,enabled)";
      let query = supabase
        .from("jobs")
        .select(
          `${JOBS_LIST_COLUMNS}, ${feedSelect}`,
        )
        .eq("is_active", true)
        .limit(LIST_FETCH_LIMIT);

      if (useHighSignalFeedJoin) {
        query = query
          .eq("is_target_role", true)
          .eq("is_noise", false)
          .gte("relevance_score", 30)
          .eq("source_feed_registry.enabled", true)
          .eq("source_feed_registry.high_signal_eligible", true)
          .in("source_feed_registry.quality_band", ["trusted", "verified"]);
      } else if (lens === "graduate_trainee") {
        query = query
          .eq("is_noise", false)
          .gte("relevance_score", 15)
          .or("is_grad_program.eq.true,career_stage.in.(graduate,trainee,junior),years_required_min.lte.2");
      } else if (lens === "broad") {
        // Same definition as the landing page count: target roles that aren't noise.
        query = query.eq("is_target_role", true).eq("is_noise", false);
      }

      if (lang !== "all") {
        query = query.eq("lang", lang);
      }
      if (remoteOnly) {
        query = query.eq("remote_flag", true);
      }
      if (normalizedSearchTerm) {
        const term = normalizedSearchTerm.replace(/[(),]/g, " ");
        query = query.or(`headline.ilike.%${term}%,employer_name.ilike.%${term}%,company_canonical.ilike.%${term}%`);
      }

      if (deadlineFocus !== "none") {
        query = query
          .not("application_deadline", "is", null)
          .gte("application_deadline", todayIso)
          .order("application_deadline", { ascending: true })
          .order("relevance_score", { ascending: false })
          .order("published_at", { ascending: false });

        if (deadlineFocus === "today") {
          query = query.eq("application_deadline", todayIso);
        } else if (deadlineFocus === "week") {
          query = query.lte("application_deadline", weekEndIso);
        }
      } else {
        query = query
          .order("relevance_score", { ascending: false })
          .order("published_at", { ascending: false });
      }

      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });

  const activeSearchCount = rawJobsData?.length ?? 0;
  const roleCounts = useRoleCounts();

  const { data: searchCoverage } = useQuery({
    queryKey: ["jobs-search-coverage", debouncedSearch],
    enabled: debouncedSearch.trim().length >= 2,
    staleTime: 30_000,
    queryFn: async () => {
      const term = debouncedSearch.trim().replace(/[(),]/g, " ");

      const visibleQuery = supabase
        .from("jobs")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true)
        .eq("is_noise", false)
        .or(`headline.ilike.%${term}%,employer_name.ilike.%${term}%,company_canonical.ilike.%${term}%`);

      const { count: visibleCount, error: visibleError } = await visibleQuery;
      if (visibleError) throw visibleError;

      return {
        visibleCount: visibleCount ?? 0,
      };
    },
  });

  const { data: atsResumes } = useQuery({
    queryKey: ["ats-resumes", user?.id],
    enabled: !!user,
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("resume_versions")
        .select("id, label, file_name, parsed_text, is_default, created_at")
        .eq("user_id", user!.id)
        .not("parsed_text", "is", null)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: true });

      if (error) throw error;
      return (data ?? []).filter((resume) => typeof resume.parsed_text === "string" && resume.parsed_text.length > 0);
    },
  });

  const activeAtsResume = useMemo(() => {
    if (!atsResumes || atsResumes.length === 0) return null;
    const defaultResume = atsResumes.find((resume) => resume.is_default) ?? atsResumes[0];
    if (selectedAtsResumeId === "auto") return defaultResume;
    return atsResumes.find((resume) => resume.id === selectedAtsResumeId) ?? defaultResume;
  }, [atsResumes, selectedAtsResumeId]);

  useEffect(() => {
    if (!atsResumes || atsResumes.length === 0) {
      if (selectedAtsResumeId !== "auto") setSelectedAtsResumeId("auto");
      return;
    }
    if (selectedAtsResumeId === "auto") return;
    if (!atsResumes.some((resume) => resume.id === selectedAtsResumeId)) {
      setSelectedAtsResumeId("auto");
    }
  }, [atsResumes, selectedAtsResumeId]);

  const { data: userSkills } = useQuery({
    queryKey: ["user-skills", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("user_skills").select("skill").eq("user_id", user!.id);
      if (error) throw error;
      return new Set((data ?? []).map((item) => item.skill.toLowerCase()));
    },
  });

  const companyCoverageEntry = useMemo(() => findCompanyRegistryEntry(debouncedSearch), [debouncedSearch]);

  const rankedJobsView = useMemo(() => {
    const sourceJobs = [...(rawJobsData ?? [])];
    const normalizedSearchTerm = debouncedSearch.trim();

    const feedFor = (job: (typeof sourceJobs)[number]) =>
      (
        job as {
          source_feed_registry?: {
            quality_band?: string | null;
            high_signal_eligible?: boolean | null;
            enabled?: boolean | null;
          } | null;
        }
      ).source_feed_registry;

    const passesLens = (job: (typeof sourceJobs)[number], currentLens: Lens) => {
      return jobPassesLens(job, currentLens, feedFor(job), includeJobtechInHighSignal);
    };

    const applyFilters = (
      jobs: typeof sourceJobs,
      options: {
        currentLens: Lens;
        hideSwedish: boolean;
        hideCitizenship: boolean;
        hideYears: boolean;
        hideConsultancies: boolean;
        confirmedGraduateOnly?: boolean;
      },
    ) => {
      let rows = jobs.filter((job) => passesLens(job, options.currentLens));
      if (options.currentLens === "graduate_trainee" && options.confirmedGraduateOnly) {
        rows = rows.filter((job) => {
          const stage = effectiveCareerStage(job.career_stage, job.career_stage_confidence);
          return boolValue(job.is_grad_program) || stage === "graduate" || stage === "trainee";
        });
      }

      if (options.hideSwedish) {
        rows = rows.filter((job) => !boolValue(job.swedish_required));
      }
      if (options.hideCitizenship) {
        rows = rows.filter(
          (job) => !boolValue(job.citizenship_required) && !boolValue(job.security_clearance_required),
        );
      }
      if (options.hideYears) {
        rows = rows.filter((job) => !requiresThreePlusYears(job));
      }
      if (options.hideConsultancies) {
        rows = rows.filter((job) => !effectiveConsultancyFlag(job));
      }

      return rows;
    };

    let rows = applyFilters(sourceJobs, {
      currentLens: lens,
      hideSwedish: hideSwedishRequired,
      hideCitizenship: hideCitizenshipRestricted,
      hideYears: hideThreePlusYears,
      hideConsultancies,
      confirmedGraduateOnly,
    });
    let fallbackMode: SearchFallbackMode = "none";

    if (normalizedSearchTerm && rows.length === 0) {
      const fallbacks: Array<{
        mode: SearchFallbackMode;
        options: {
          currentLens: Lens;
          hideSwedish: boolean;
          hideCitizenship: boolean;
          hideYears: boolean;
          hideConsultancies: boolean;
          confirmedGraduateOnly?: boolean;
        };
      }> = [];

      if (hideThreePlusYears) {
        fallbacks.push(
          {
            mode: "show_experience",
            options: {
              currentLens: lens,
              hideSwedish: hideSwedishRequired,
              hideCitizenship: hideCitizenshipRestricted,
              hideYears: false,
              hideConsultancies,
            },
          },
          {
            mode: "show_both",
            options: {
              currentLens: lens,
              hideSwedish: hideSwedishRequired,
              hideCitizenship: hideCitizenshipRestricted,
              hideYears: false,
              hideConsultancies,
            },
          },
        );
      }

      if (lens !== "high_signal") {
        fallbacks.push({
          mode: "show_both_best_matches",
          options: {
            currentLens: "high_signal",
            hideSwedish: hideSwedishRequired,
            hideCitizenship: hideCitizenshipRestricted,
            hideYears: hideThreePlusYears,
            hideConsultancies,
          },
        });
      }

      for (const fallback of fallbacks) {
        const recovered = applyFilters(sourceJobs, fallback.options);
        if (recovered.length > 0) {
          rows = recovered;
          fallbackMode = fallback.mode;
          break;
        }
      }
    }

    const bestByKey = new Map<string, (typeof rows)[number]>();
    const orderByKey = new Map<string, number>();
    rows.forEach((job, index) => {
      const semanticKey = semanticJobDedupeKey(job);
      const dedupeKey = semanticKey || normalizeDedupeValue(job.source_url) || String(job.id);
      if (!orderByKey.has(dedupeKey)) orderByKey.set(dedupeKey, index);
      const existing = bestByKey.get(dedupeKey);
      if (!existing || duplicateCandidateScore(job) > duplicateCandidateScore(existing)) {
        bestByKey.set(dedupeKey, job);
      }
    });
    rows = Array.from(bestByKey.entries())
      .sort((a, b) => (orderByKey.get(a[0]) ?? 0) - (orderByKey.get(b[0]) ?? 0))
      .map(([, job]) => job);

    return { rows, fallbackMode };
  }, [
    rawJobsData,
    hideSwedishRequired,
    hideCitizenshipRestricted,
    hideThreePlusYears,
    hideConsultancies,
    confirmedGraduateOnly,
    lens,
    debouncedSearch,
    includeJobtechInHighSignal,
  ]);

  const rankAndFilterJobs = useMemo(
    () =>
      rankedJobsView.rows.filter(
        (job) =>
          (postedWithin === "any" || passesPostedWithin(job.published_at ? String(job.published_at) : null, postedWithin)) &&
          (!hideSeen || !seenSnapshot.has(job.id)) &&
          countries.includes(jobCountry(job)) &&
          passesCompanyScope(job, companyScope),
      ),
    [rankedJobsView.rows, postedWithin, hideSeen, seenSnapshot, countries, companyScope],
  );
  const searchFallbackMode = rankedJobsView.fallbackMode;
  const rankedJobIds = useMemo(() => rankAndFilterJobs.map((job) => job.id), [rankAndFilterJobs]);

  const { data: allJobTags } = useQuery({
    queryKey: ["job-tags-ranked", rankedJobIds.join(",")],
    enabled: rankedJobIds.length > 0,
    staleTime: 300_000,
    placeholderData: (previous) => previous,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("job_tags")
        .select("job_id, tag")
        .in("job_id", rankedJobIds);
      if (error) throw error;
      return data ?? [];
    },
  });

  const tagsByJobId = useMemo(() => {
    return (allJobTags ?? []).reduce((acc, item) => {
      if (!acc[item.job_id]) acc[item.job_id] = [];
      acc[item.job_id].push(item.tag);
      return acc;
    }, {} as Record<number, string[]>);
  }, [allJobTags]);

  const { data: trackedStatuses } = useQuery({
    queryKey: ["tracked-statuses", user?.id, rankedJobIds.join(",")],
    enabled: !!user && rankedJobIds.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracked_jobs")
        .select("job_id, status")
        .eq("user_id", user!.id)
        .in("job_id", rankedJobIds);
      if (error) throw error;
      return data ?? [];
    },
  });

  const trackedStatusByJobId = useMemo(() => {
    return (trackedStatuses ?? []).reduce((acc, item) => {
      acc[item.job_id] = String(item.status ?? "");
      return acc;
    }, {} as Record<number, string>);
  }, [trackedStatuses]);

  const { data: appliedJobIdRows } = useQuery({
    queryKey: ["applied-job-ids", user?.id, rankedJobIds.join(",")],
    enabled: !!user && rankedJobIds.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("applications")
        .select("job_id")
        .eq("user_id", user!.id)
        .not("job_id", "is", null)
        .in("job_id", rankedJobIds);
      if (error) throw error;
      return data ?? [];
    },
  });

  const appliedJobIds = useMemo(() => {
    return new Set(
      (appliedJobIdRows ?? [])
        .map((row) => row.job_id)
        .filter((jobId): jobId is number => typeof jobId === "number" && jobId > 0),
    );
  }, [appliedJobIdRows]);

  const atsByJobId = useMemo(() => {
    const parsedText = activeAtsResume?.parsed_text;
    if (
      !parsedText ||
      rankAndFilterJobs.length === 0 ||
      (rankedJobIds.length > 0 && Object.keys(tagsByJobId).length === 0)
    ) {
      return {} as Record<number, AtsScanResult>;
    }

    return rankAndFilterJobs.reduce<Record<number, AtsScanResult>>((acc, job) => {
      const tags = tagsByJobId[job.id] ?? [];
      const result = matchResumeToJob(jobRecordToAtsKeywordInput(job, tags), {
        resumeText: parsedText,
        trackedSkills: userSkills ?? [],
      });
      if (result.keywordCount === 0) return acc;
      acc[job.id] = result;
      return acc;
    }, {});
  }, [activeAtsResume?.parsed_text, rankAndFilterJobs, rankedJobIds.length, tagsByJobId, userSkills]);

  const suitabilityByJobId = useMemo(() => {
    const preferredCompanies = new Set(
      (userRankingState?.preferred_companies ?? []).map((value) => normalizeCompanyName(value)),
    );
    const demotedCompanies = new Set(
      (userRankingState?.demoted_companies ?? []).map((value) => normalizeCompanyName(value)),
    );
    const preferredRoleFamilies = new Set(
      (userRankingState?.preferred_role_families ?? []).map((value) => String(value).toLowerCase()),
    );
    const demotedRoleFamilies = new Set(
      (userRankingState?.demoted_role_families ?? []).map((value) => String(value).toLowerCase()),
    );

    return rankAndFilterJobs.reduce<Record<number, ReturnType<typeof suitabilityScore>>>((acc, job) => {
      const canonical = normalizeCompanyName(job.company_canonical || job.employer_name);
      const roleFamily = String(job.role_family || "").toLowerCase();
      const feed = (
        job as {
          source_feed_registry?: { quality_band?: string | null } | null;
        }
      ).source_feed_registry;
      let companyRoleDelta = 0;
      if (canonical && preferredCompanies.has(canonical)) companyRoleDelta += 10;
      if (canonical && demotedCompanies.has(canonical)) companyRoleDelta -= 15;
      if (roleFamily && preferredRoleFamilies.has(roleFamily)) companyRoleDelta += 8;
      if (roleFamily && demotedRoleFamilies.has(roleFamily)) companyRoleDelta -= 12;

      const locationBoost = profileLocationBoost(job, userProfile);
      const headlineBoost = profileHeadlineBoost(job, userProfile);
      const feedbackDelta = aggregatePersonalFeedbackDelta({
        companyRoleDelta,
        highSignalScoreDelta: userRankingState?.high_signal_score_delta,
      });

      acc[job.id] = suitabilityScore(job, {
        atsMatch: activeAtsResume?.parsed_text ? (atsByJobId[job.id]?.score ?? null) : null,
        watched: watchedSet.has(canonical),
        qualityBand: feed?.quality_band,
        feedbackDelta,
        profileLocationBoost: locationBoost,
        profileHeadlineBoost: headlineBoost,
      });
      return acc;
    }, {});
  }, [activeAtsResume?.parsed_text, atsByJobId, rankAndFilterJobs, userProfile, userRankingState, watchedSet]);

  const sortedJobs = useMemo(() => {
    const rows = [...rankAndFilterJobs];
    if (rows.length <= 1) return rows;

    const baseOrderById = new Map(rows.map((job, index) => [job.id, index]));
    const baseOrderDiff = (aId: number, bId: number) => (baseOrderById.get(aId) ?? 0) - (baseOrderById.get(bId) ?? 0);
    const recommendationTieBreak = (a: (typeof rows)[number], b: (typeof rows)[number]) => {
      const freshnessDiff = timeValue(String(b.published_at || "")) - timeValue(String(a.published_at || ""));
      if (freshnessDiff !== 0) return freshnessDiff;

      const targetDiff =
        Number(boolValue((b as { is_target_role?: unknown }).is_target_role)) -
        Number(boolValue((a as { is_target_role?: unknown }).is_target_role));
      if (targetDiff !== 0) return targetDiff;

      const directDiff =
        Number(boolValue((b as { is_direct_company_source?: unknown }).is_direct_company_source)) -
        Number(boolValue((a as { is_direct_company_source?: unknown }).is_direct_company_source));
      if (directDiff !== 0) return directDiff;

      const stageDiff =
        careerStageAdjustment(effectiveCareerStage(b.career_stage, b.career_stage_confidence)) -
        careerStageAdjustment(effectiveCareerStage(a.career_stage, a.career_stage_confidence));
      if (stageDiff !== 0) return stageDiff;

      const yearsDiff = yearsValue(a.years_required_min) - yearsValue(b.years_required_min);
      if (yearsDiff !== 0) return yearsDiff;

      const langDiff = langRank(String(b.lang || "")) - langRank(String(a.lang || ""));
      if (langDiff !== 0) return langDiff;

      if (effectiveConsultancyFlag(a) !== effectiveConsultancyFlag(b)) {
        return Number(effectiveConsultancyFlag(a)) - Number(effectiveConsultancyFlag(b));
      }

      const tierA = TIER_RANK[String(a.company_tier || "unknown")] ?? 3;
      const tierB = TIER_RANK[String(b.company_tier || "unknown")] ?? 3;
      if (tierA !== tierB) return tierA - tierB;

      return numberValue(b.id) - numberValue(a.id);
    };

    if (sortBy === "relevance") {
      return rows.sort((a, b) => {
        const ownerDiff = compareForOwner(a, b, taste);
        if (ownerDiff !== 0) return ownerDiff;
        const diff = (suitabilityByJobId[b.id]?.score ?? 0) - (suitabilityByJobId[a.id]?.score ?? 0);
        if (diff !== 0) return diff;
        return recommendationTieBreak(a, b);
      });
    }

    if (sortBy === "newest") {
      // Inside each freshness group (today / this week / earlier): no experience, then 0-2 years, then the rest.
      return rows.sort((a, b) => {
        const groupDiff =
          FRESHNESS_ORDER[freshnessGroup(textField(a, "published_at"))] - FRESHNESS_ORDER[freshnessGroup(textField(b, "published_at"))];
        if (groupDiff !== 0) return groupDiff;
        const ownerDiff = compareForOwner(a, b, taste);
        if (ownerDiff !== 0) return ownerDiff;
        const diff = timeValue(String(b.published_at || "")) - timeValue(String(a.published_at || ""));
        if (diff !== 0) return diff;
        return baseOrderDiff(a.id, b.id);
      });
    }

    if (sortBy === "deadline") {
      return rows.sort((a, b) => {
        const aValue = a.application_deadline ? Date.parse(`${a.application_deadline}T00:00:00`) : Number.POSITIVE_INFINITY;
        const bValue = b.application_deadline ? Date.parse(`${b.application_deadline}T00:00:00`) : Number.POSITIVE_INFINITY;
        const diff = aValue - bValue;
        if (diff !== 0) return diff;
        return baseOrderDiff(a.id, b.id);
      });
    }

    if (!activeAtsResume?.parsed_text) return rows;

    return rows.sort((a, b) => {
      const bScore = atsByJobId[b.id]?.score ?? -1;
      const aScore = atsByJobId[a.id]?.score ?? -1;
      const diff = bScore - aScore;
      if (diff !== 0) return diff;
      return baseOrderDiff(a.id, b.id);
    });
  }, [activeAtsResume?.parsed_text, atsByJobId, rankAndFilterJobs, sortBy, suitabilityByJobId, taste]);

  const visibleJobs = useMemo(
    () => sortedJobs.filter((job) => !hiddenJobIds.has(job.id)),
    [sortedJobs, hiddenJobIds],
  );

  const [picksHidden, setPicksHidden] = useState(() => {
    try {
      return window.localStorage.getItem("swejobs:picks-hidden") === "1";
    } catch {
      return false;
    }
  });
  const togglePicks = () => {
    setPicksHidden((value) => {
      try {
        window.localStorage.setItem("swejobs:picks-hidden", value ? "0" : "1");
      } catch {
        // Private mode: the choice lasts this visit.
      }
      return !value;
    });
  };
  const topPicks = useMemo(
    () =>
      selectTopPicks(visibleJobs as unknown as Array<Parameters<typeof topPick>[0] & { id: number; headline: string }>, {
        limit: 3,
        exclude: appliedJobIds,
        taste,
      }),
    [visibleJobs, appliedJobIds, taste],
  );

  const total = visibleJobs.length;
  // A role shown in Top picks isn't repeated in the list right under it.
  const picksShown = topPicks.length > 0 && !debouncedSearch.trim() && !picksHidden;
  const listJobs = useMemo(() => {
    if (!picksShown) return visibleJobs;
    const pickIds = new Set(topPicks.map((job) => job.id));
    return visibleJobs.filter((job) => !pickIds.has(job.id));
  }, [picksShown, topPicks, visibleJobs]);
  const totalPages = Math.max(1, Math.ceil(listJobs.length / PAGE_SIZE));

  const jobs = useMemo(() => {
    const start = page * PAGE_SIZE;
    return listJobs.slice(start, start + PAGE_SIZE);
  }, [page, listJobs]);

  useEffect(() => {
    setPage(0);
  }, [
    lens,
    hideSwedishRequired,
    hideCitizenshipRestricted,
    hideThreePlusYears,
    hideConsultancies,
    confirmedGraduateOnly,
    includeJobtechInHighSignal,
    search,
    lang,
    remoteOnly,
    deadlineFocus,
    sortBy,
  ]);

  useEffect(() => {
    if (page >= totalPages) {
      setPage(Math.max(0, totalPages - 1));
    }
  }, [page, totalPages]);

  useEffect(() => {
    if (isLoading) return;
    if (selectedId == null) return;
    if (!jobs.some((job) => job.id === selectedId)) {
      setSelectedIdx(-1);
    }
  }, [jobs, selectedId, isLoading]);

  const hasActiveFilters =
    deadlineFocus !== "none" ||
    lens !== "broad" ||
    sortBy !== DEFAULT_VIEW_PREFS.sortBy ||
    lang !== "all" ||
    remoteOnly ||
    !hideSwedishRequired ||
    !hideCitizenshipRestricted ||
    !hideThreePlusYears ||
    !hideConsultancies ||
    confirmedGraduateOnly ||
    includeJobtechInHighSignal ||
    hiddenJobIds.size > 0 ||
    postedWithin !== DEFAULT_VIEW_PREFS.postedWithin ||
    hideSeen ||
    search.trim().length > 0;

  const activeFilterCount =
    Number(lang !== "all") +
    Number(remoteOnly) +
    Number(!hideThreePlusYears) +
    Number(!hideConsultancies) +
    Number(confirmedGraduateOnly) +
    Number(!hideSwedishRequired) +
    Number(!hideCitizenshipRestricted) +
    Number(includeJobtechInHighSignal) +
    Number(hiddenJobIds.size > 0) +
    Number(postedWithin !== DEFAULT_VIEW_PREFS.postedWithin) +
    Number(hideSeen);

  const clearFilters = () => {
    setLens("broad");
    setSearch("");
    setLang("all");
    setRemoteOnly(false);
    setHideSwedishRequired(true);
    setHideCitizenshipRestricted(true);
    setHideThreePlusYears(true);
    setHideConsultancies(true);
    setConfirmedGraduateOnly(false);
    setIncludeJobtechInHighSignal(false);
    clearHiddenJobs();
    setSortBy(DEFAULT_VIEW_PREFS.sortBy as JobSort);
    setPostedWithin(DEFAULT_VIEW_PREFS.postedWithin);
    setHideSeen(false);
    setPage(0);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("swejobs.high-signal.include-jobtech", "false");
      window.localStorage.setItem("swejobs.jobs.hidden-ids", "[]");
    }
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("deadline");
      next.delete("search");
      next.delete("q");
      next.delete("coverage");
      next.delete("lang");
      next.delete("language");
      next.delete("remote");
      next.delete("confirmed");
      next.delete("lens");
      next.delete("jobtech");
      return next;
    });
  };

  const coverageBanner = useMemo(() => {
    if (!debouncedSearch.trim() || !companyCoverageEntry) return null;

    const provider = providerLabel(companyCoverageEntry.provider);
    const displayName = companyCoverageEntry.display_name;

    if (companyCoverageEntry.status === "connected" && total > 0) {
      return {
        tone: "info" as const,
        title: `Connected source: ${provider}`,
        body: `${displayName} is covered by SweJobs and active roles are shown below.`,
      };
    }

    if (companyCoverageEntry.status === "connected") {
      return {
        tone: "info" as const,
        title: `Connected source: ${provider}`,
        body: `SweJobs is connected to ${displayName} via ${provider}, but no active roles matched your current filters.`,
      };
    }

    if (companyCoverageEntry.status === "connected_jobtech" && total > 0) {
      return {
        tone: "info" as const,
        title: "Connected via JobTech",
        body: `${displayName} roles are available through JobTech aggregation and shown below.`,
      };
    }

    if (companyCoverageEntry.status === "connected_jobtech") {
      return {
        tone: "info" as const,
        title: "Connected via JobTech",
        body: `${displayName} is tracked through JobTech aggregation, but no active roles matched your current filters.`,
      };
    }

    if (companyCoverageEntry.status === "planned") {
      return {
        tone: "warning" as const,
        title: `${displayName} is not connected yet`,
        body: `${displayName} is on the SweJobs target list, but it is not connected yet. Current results reflect JobTech plus currently connected company sources.`,
      };
    }

    if (companyCoverageEntry.status === "blocked") {
      return {
        tone: "warning" as const,
        title: `${displayName} is currently blocked`,
        body: `${displayName} is tracked by SweJobs, but we have not found a stable public source for it yet.`,
      };
    }

    return {
      tone: "warning" as const,
      title: `${displayName} is a fallback candidate`,
      body: `${displayName} is high priority, but only an HTML fallback path is currently plausible. Structured source support has not been verified yet.`,
    };
  }, [companyCoverageEntry, debouncedSearch, total]);

  const {
    data: detail,
    isLoading: detailLoading,
    isError: detailIsError,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: ["job", selectedId],
    enabled: !!selectedId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs")
        .select(
          JOBS_DETAIL_COLUMNS,
        )
        .eq("id", selectedId!)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data: detailTags } = useQuery({
    queryKey: ["job-tags", selectedId],
    enabled: !!selectedId,
    queryFn: async () => {
      const { data, error } = await supabase.from("job_tags").select("tag").eq("job_id", selectedId!);
      if (error) throw error;
      return data?.map((item) => item.tag) ?? [];
    },
  });

  const { data: tracking } = useQuery({
    queryKey: ["tracked", selectedId],
    enabled: !!user && !!selectedId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracked_jobs")
        .select("id, status, notes, created_at, updated_at")
        .eq("job_id", selectedId!)
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [notes, setNotes] = useState("");
  const [appliedFeedbackJobId, setAppliedFeedbackJobId] = useState<number | null>(null);
  const [showAtsDetails, setShowAtsDetails] = useState(false);
  const [showNotes, setShowNotes] = useState(false);

  useEffect(() => {
    if (tracking) {
      setNotes(tracking.notes ?? "");
    } else {
      setNotes("");
    }
  }, [tracking]);

  useEffect(() => {
    setAppliedFeedbackJobId(null);
    setShowAtsDetails(false);
    setShowNotes(false);
  }, [selectedId]);

  const upsertTracking = useMutation({
    mutationFn: async (values: { status: string; notes?: string; target: TrackTarget }) => {
      const { target } = values;
      const row: { user_id: string; job_id: number; status: string; notes?: string } = {
        user_id: user!.id,
        job_id: target.jobId,
        status: values.status,
      };
      if (values.notes !== undefined) row.notes = values.notes;
      const { error } = await supabase.from("tracked_jobs").upsert(row, { onConflict: "user_id,job_id" });
      if (error) throw error;

      if (values.status === "applied") {
        const { error: applicationError } = await supabase.from("applications").upsert(
          buildSweJobsApplication({
            userId: user!.id,
            jobId: target.jobId,
            company: target.company,
            jobTitle: target.title,
            jobUrl: target.url,
          }),
          { onConflict: "user_id,request_id" },
        );
        if (applicationError) throw applicationError;
      }
    },
    onSuccess: (_data, values) => {
      const { target } = values;
      qc.invalidateQueries({ queryKey: ["tracked", target.jobId] });
      qc.invalidateQueries({ queryKey: ["applications", user?.id] });
      qc.invalidateQueries({ queryKey: ["tracked-statuses", user?.id] });
      qc.invalidateQueries({ queryKey: ["applied-job-ids", user?.id] });
      qc.invalidateQueries({ queryKey: ["overview-recent-activity", user?.id] });
      void pushFeedbackEvent({
        signalType: values.status === "applied" ? "apply" : "save",
        jobId: target.jobId,
        employerName: target.employerName ?? target.company,
        roleFamily: target.roleFamily ?? null,
        sourceUrl: target.url,
      });
      if (values.status === "applied") {
        if (target.jobId === selectedId) setAppliedFeedbackJobId(target.jobId);
        toast({ title: "Added to Applications" });
      } else {
        toast({ title: "Saved" });
      }
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const clearAppliedMarkMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("tracked_jobs")
        .update({ status: "saved" })
        .eq("user_id", user!.id)
        .eq("job_id", selectedId!)
        .eq("status", "applied");
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tracked", selectedId] });
      qc.invalidateQueries({ queryKey: ["tracked-statuses", user?.id] });
      toast({ title: "Applied mark cleared" });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const watchCompany = useMutation({
    mutationFn: async (name: string) => {
      const { error } = await supabase.from("watched_companies").upsert(
        {
          user_id: user!.id,
          employer_name: name,
        },
        { onConflict: "user_id,employer_name", ignoreDuplicates: true },
      );
      if (error) throw error;
    },
    onSuccess: (_data, name) => {
      qc.invalidateQueries({ queryKey: ["watched-companies", user?.id] });
      if (selectedId && detail) {
        void pushFeedbackEvent({
          signalType: "follow_company",
          jobId: selectedId,
          employerName: detail.company_canonical || detail.employer_name,
          roleFamily: detail.role_family,
          sourceUrl: detail.source_url,
        });
      }
      toast({
        title: `Following ${name}`,
        description: "This company now gets extra ranking priority.",
      });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  useEffect(() => {
    if (!jobs.length) return;
    const handler = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (event.key === "j" || event.key === "ArrowDown") {
        event.preventDefault();
        setSelectedIdx((previous) => {
          const next = Math.min(previous + 1, jobs.length - 1);
          setSelectedId(jobs[next].id);
          return next;
        });
      } else if (event.key === "k" || event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedIdx((previous) => {
          const next = Math.max(previous - 1, 0);
          setSelectedId(jobs[next].id);
          return next;
        });
      } else if (event.key === "Escape") {
        setSelectedId(null);
        setSelectedIdx(-1);
      } else if (event.key === "Enter") {
        event.preventDefault();
        if (selectedIdx >= 0 && selectedIdx < jobs.length) {
          setSelectedId(jobs[selectedIdx].id);
          return;
        }
        if (jobs.length > 0) {
          setSelectedIdx(0);
          setSelectedId(jobs[0].id);
        }
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [jobs, selectedIdx]);

  useEffect(() => {
    if (selectedIdx >= 0 && listRef.current) {
      const items = listRef.current.querySelectorAll("[data-job-item]");
      items[selectedIdx]?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    }
  }, [selectedIdx]);

  const listAtsByJobId = atsByJobId;

  const detailAtsResult = useMemo(() => {
    const parsedText = activeAtsResume?.parsed_text;
    if (!detail || !parsedText) return null;

    // List scores use title + tags only (no descriptions in list queries); the opened job uses its full text.
    return matchResumeToJob(jobRecordToAtsKeywordInput(detail, detailTags ?? []), {
      resumeText: parsedText,
      trackedSkills: userSkills ?? [],
    });
  }, [activeAtsResume?.parsed_text, detail, detailTags, userSkills]);
  const visibleMatchedKeywords = detailAtsResult?.matchedKeywords.slice(0, 6) ?? [];
  const visibleMissingKeywords = detailAtsResult?.missingKeywords.slice(0, 6) ?? [];
  const previewMissingKeywords = detailAtsResult?.missingKeywords.slice(0, 3) ?? [];
  const detailSuitability = useMemo(() => {
    if (!detail?.id) return null;
    const cached = suitabilityByJobId[detail.id as number];
    if (cached) return cached;
    const canonical = normalizeCompanyName(detail.company_canonical || detail.employer_name);
    return suitabilityScore(detail, {
      atsMatch: detailAtsResult?.score ?? null,
      watched: watchedSet.has(canonical),
    });
  }, [detail, detailAtsResult?.score, suitabilityByJobId, watchedSet]);
  const detailFitReason = useMemo(() => {
    if (!detailSuitability) return null;
    return (
      detailSuitability.reasons.find(
        (candidate) =>
          candidate !== "Relevant software role" && !/resume match/i.test(candidate),
      ) ?? null
    );
  }, [detailSuitability]);
  const detailRestrictions = useMemo(() => {
    if (!detail) return [];
    const restrictions: string[] = [];
    if (detail.years_required_min != null) restrictions.push(`${detail.years_required_min}+ years requested`);
    if (detail.swedish_required) restrictions.push("Swedish required");
    if (detail.citizenship_required) restrictions.push("Citizenship/work permit restriction");
    if (detail.security_clearance_required) restrictions.push("Security clearance");
    if (effectiveConsultancyFlag(detail)) restrictions.push("Consultancy role");
    return restrictions;
  }, [detail]);

  const detailDisplayEmployer = detail
    ? companyDisplayName(detail.company_canonical, detail.employer_name)
    : "";
  const detailTarget: TrackTarget | null =
    detail && selectedId
      ? {
          jobId: selectedId,
          company: detail.employer_name ?? "Unknown",
          title: detail.headline,
          url: detail.source_url ?? null,
          employerName: detail.company_canonical || detail.employer_name,
          roleFamily: detail.role_family,
        }
      : null;

  useEffect(() => {
    if (!user || typeof window === "undefined") return;
    const checkForPrompt = () => {
      if (document.visibilityState !== "visible") return;
      const pending = takeEligiblePrompt(window.sessionStorage, window.localStorage, Date.now());
      if (pending) setApplyPrompt(pending);
    };
    document.addEventListener("visibilitychange", checkForPrompt);
    window.addEventListener("focus", checkForPrompt);
    return () => {
      document.removeEventListener("visibilitychange", checkForPrompt);
      window.removeEventListener("focus", checkForPrompt);
    };
  }, [user]);

  /** Remember which posting you opened so SweJobs can ask "Did you apply?" when you come back. */
  const notePostingOpened = (posting: { jobId: number; title: string; company: string; url: string | null }) => {
    if (!user || typeof window === "undefined" || appliedJobIds.has(posting.jobId)) return;
    recordPostingOpen(window.sessionStorage, { ...posting, at: Date.now() });
  };

  const answerApplyPrompt = (answer: "applied" | "not_for_me" | "later" | "dismiss") => {
    const pending = applyPrompt;
    if (!pending) return;
    if (typeof window !== "undefined") markAsked(window.localStorage, pending.jobId);
    setApplyPrompt(null);
    const target: TrackTarget = { jobId: pending.jobId, company: pending.company, title: pending.title, url: pending.url };
    if (answer === "applied") upsertTracking.mutate({ status: "applied", target });
    else if (answer === "later") upsertTracking.mutate({ status: "saved", target });
    else if (answer === "not_for_me") {
      hideJobId(pending.jobId);
      if (selectedId === pending.jobId) {
        setSelectedId(null);
        setSelectedIdx(-1);
      }
    }
  };

  return (
    <AppLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Explore</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isLoading
              ? "Finding roles…"
              : deadlineFocus === "today"
              ? `${pluralizeJobs(total)} due today`
              : deadlineFocus === "week"
                ? `${pluralizeJobs(total)} closing this week`
                : deadlineFocus === "upcoming"
                  ? `${pluralizeJobs(total)} with upcoming deadlines`
                  : exploreCountLabel(total, lens === "broad" ? roleCounts.data?.eligible : undefined)}
          </p>
        </div>
        <div className="inline-flex rounded-lg bg-muted p-1" role="group" aria-label="Lens">
          {LENSES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={lens === item.id}
              onClick={() => selectLens(item.id)}
              title={item.description}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                lens === item.id ? "bg-card text-foreground shadow-card" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        </div>

        {deadlineFocus !== "none" && (
          <div className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger">
            <p className="font-medium text-foreground">
              {deadlineFocus === "today"
                ? "Deadline focus: due today"
                : deadlineFocus === "week"
                  ? "Deadline focus: closing this week"
                  : "Deadline focus: all upcoming deadlines"}
            </p>
            <p className="mt-1 text-muted-foreground">
              This view is opened from the homepage deadline widgets and is sorted by closing date first.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search roles"
              aria-label="Search roles or companies"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-10 pl-10"
            />
            {isSearchPending ? (
              <span className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-primary/60 border-t-transparent" aria-label="Updating search results" />
            ) : null}
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className="h-10 gap-2 text-muted-foreground hover:text-foreground"
                aria-label="Open filters"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filters
                {activeFilterCount > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-2xs font-semibold text-primary-foreground">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(calc(100vw-2rem),22rem)] space-y-4 p-4">
              <div className="space-y-2 border-b border-border/60 pb-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold">Role visibility</h3>
                  <Badge variant="outline" className="text-[10px] font-normal">
                    4 safeguards on
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Senior, consultancy, Swedish-required, and restricted roles are hidden by default.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Language</p>
                  <Select value={lang} onValueChange={(value) => setLang(normalizeLanguageParam(value))}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All languages</SelectItem>
                      <SelectItem value="en">English</SelectItem>
                      <SelectItem value="mixed">English & Swedish</SelectItem>
                      <SelectItem value="sv">Swedish</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Preferences</p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs">Remote only</span>
                    <Switch checked={remoteOnly} onCheckedChange={setRemoteOnly} />
                  </div>
                </div>

                {lens === "high_signal" && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs">Include Swedish job bank listings</span>
                      <Switch
                        checked={includeJobtechInHighSignal}
                        onCheckedChange={(next) => {
                          setIncludeJobtechInHighSignal(next);
                          if (typeof window !== "undefined") {
                            window.localStorage.setItem("swejobs.high-signal.include-jobtech", String(next));
                          }
                        }}
                      />
                    </div>
                    <p className="text-[10px] leading-snug text-muted-foreground">
                      Adds roles sourced via Arbetsförmedlingen (JobTech), not just direct company feeds.
                    </p>
                  </div>
                )}
                {lens === "graduate_trainee" && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs">Confirmed programs only</span>
                    <Switch checked={confirmedGraduateOnly} onCheckedChange={setConfirmedGraduateOnly} />
                  </div>
                )}

                <div className="space-y-3 border-t border-border/60 pt-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Safety filters</p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs">Hide 3+ years experience</span>
                    <Switch checked={hideThreePlusYears} onCheckedChange={setHideThreePlusYears} />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs">Hide consultancies</span>
                    <Switch checked={hideConsultancies} onCheckedChange={setHideConsultancies} />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs">Hide Swedish-required</span>
                    <Switch checked={hideSwedishRequired} onCheckedChange={setHideSwedishRequired} />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs">Hide citizenship-restricted</span>
                    <Switch checked={hideCitizenshipRestricted} onCheckedChange={setHideCitizenshipRestricted} />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs">Hide seen</span>
                    <Switch checked={hideSeen} onCheckedChange={toggleHideSeen} aria-label="Hide seen" />
                  </div>
                </div>

                <div className="space-y-3 border-t border-border/60 pt-3 sm:hidden">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Sort and match</p>
                  <Select value={postedWithin} onValueChange={(value) => { setPostedWithin(value as PostedWithin); setPage(0); }}>
                    <SelectTrigger className="h-8 w-full text-xs" aria-label="Posted within (mobile)">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {POSTED_WITHIN_OPTIONS.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={sortBy} onValueChange={(value) => setSortBy(value as JobSort)}>
                    <SelectTrigger className="h-8 w-full text-xs" aria-label="Sort jobs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {JOB_SORT_OPTIONS.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {user && (atsResumes?.length ?? 0) > 1 ? (
                    <Select value={selectedAtsResumeId} onValueChange={setSelectedAtsResumeId}>
                      <SelectTrigger className="h-8 w-full text-xs" aria-label="Résumé for job matching">
                        <SelectValue placeholder="Résumé for match" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">
                          {activeAtsResume
                            ? `Default (${activeAtsResume.file_name || activeAtsResume.label})`
                            : "Default résumé"}
                        </SelectItem>
                        {(atsResumes ?? []).map((resume) => (
                          <SelectItem key={resume.id} value={resume.id}>
                            {resume.file_name || resume.label}
                            {resume.is_default ? " (Default)" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : null}
                </div>
              </div>
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters} className="h-8 w-full text-xs">
                  Reset all controls
                </Button>
              )}
              {user && (atsResumes?.length ?? 0) > 0 ? (
                <Button variant="outline" size="sm" onClick={() => setResumeUploadOpen(true)} className="h-8 w-full gap-1.5 text-xs">
                  <FileUp className="h-3.5 w-3.5" /> Upload another résumé
                </Button>
              ) : null}
            </PopoverContent>
          </Popover>

          <Select value={postedWithin} onValueChange={(value) => { setPostedWithin(value as PostedWithin); setPage(0); }}>
            <SelectTrigger className="hidden h-10 w-40 sm:flex" aria-label="Posted within">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {POSTED_WITHIN_OPTIONS.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sortBy} onValueChange={(value) => setSortBy(value as JobSort)}>
            <SelectTrigger className="hidden h-10 w-40 sm:flex" aria-label="Sort jobs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {JOB_SORT_OPTIONS.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {user && (atsResumes?.length ?? 0) > 1 ? (
            <Select value={selectedAtsResumeId} onValueChange={setSelectedAtsResumeId}>
              <SelectTrigger className="hidden h-10 w-56 sm:flex" aria-label="Résumé for job matching">
                <SelectValue placeholder="Resume for match" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">
                  {activeAtsResume
                    ? `Default (${activeAtsResume.file_name || activeAtsResume.label})`
                    : "Default résumé"}
                </SelectItem>
                {(atsResumes ?? []).map((resume) => (
                  <SelectItem key={resume.id} value={resume.id}>
                    {resume.file_name || resume.label}
                    {resume.is_default ? " (Default)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          {user && (atsResumes?.length ?? 0) === 0 ? (
            <Button variant="ghost" className="h-10 gap-2 text-muted-foreground hover:text-foreground" onClick={() => setResumeUploadOpen(true)}>
              <FileUp className="h-4 w-4" />
              Add résumé
            </Button>
          ) : null}
        </div>

        {/* Phones: one row that scrolls sideways, faded at the right edge so it reads as "more this way". */}
        <div className="-mx-4 flex items-center gap-x-4 gap-y-2 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 sm:[mask-image:none] [&>div]:shrink-0 [&>div]:flex-nowrap sm:[&>div]:flex-wrap">
          <CountryChips selected={countries} onChange={changeCountries} />
          <CompanyChips scope={companyScope} onChange={changeCompanyScope} />
        </div>

        {hasActiveFilters && (
          <div className="-mt-1 flex flex-wrap items-center gap-1.5">
            {filterChips.map((chip) => (
              <Badge key={chip.id} variant="secondary" className="h-7 gap-1.5 rounded-full pl-3 pr-2 text-xs font-medium">
                {chip.label}
                <button
                  type="button"
                  onClick={() => clearChip(chip.id)}
                  className="hover:text-foreground"
                  aria-label={`Remove filter: ${chip.label}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
            {includeJobtechInHighSignal && (
              <Badge variant="secondary" className="h-7 gap-1.5 rounded-full pl-3 pr-2 text-xs font-medium">
                JobTech pass-through enabled
                <button
                  type="button"
                  onClick={() => {
                    setIncludeJobtechInHighSignal(false);
                    if (typeof window !== "undefined") {
                      window.localStorage.setItem("swejobs.high-signal.include-jobtech", "false");
                    }
                  }}
                  className="hover:text-foreground"
                  aria-label="Disable JobTech pass-through"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            {hiddenJobIds.size > 0 && (
              <Badge variant="secondary" className="h-7 gap-1.5 rounded-full pl-3 pr-2 text-xs font-medium">
                {hiddenJobIds.size} hidden
                <button
                  type="button"
                  onClick={() => {
                    clearHiddenJobs();
                  }}
                  className="hover:text-foreground"
                  aria-label="Unhide all jobs"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            {deadlineFocus !== "none" && (
              <Badge variant="secondary" className="h-7 gap-1.5 rounded-full pl-3 pr-2 text-xs font-medium">
                Deadline: {deadlineFocus}
                <button
                  type="button"
                  onClick={() =>
                    setSearchParams((current) => {
                      const next = new URLSearchParams(current);
                      next.delete("deadline");
                      return next;
                    })
                  }
                  className="hover:text-foreground"
                  aria-label="Clear deadline focus"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            {filterChips.length > 1 ? (
              <button
                type="button"
                onClick={clearChips}
                className="ml-1 text-xs font-medium text-primary underline-offset-2 hover:underline"
              >
                Clear all
              </button>
            ) : null}
          </div>
        )}

        {sortBy === "ats_desc" && !activeAtsResume?.parsed_text ? (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-primary/25 bg-primary/5 px-3 py-2">
            <p className="text-[11px] text-muted-foreground">
              Add a résumé to sort jobs by keyword match.
            </p>
            {user ? (
              <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setResumeUploadOpen(true)}>
                Add résumé
              </Button>
            ) : null}
          </div>
        ) : null}
        {sortBy === "ats_desc" && activeAtsResume?.parsed_text ? (
          <p className="text-[11px] text-muted-foreground">
            Keyword match is not a full hiring-fit score. Experience and seniority requirements still apply.
          </p>
        ) : null}

        {topPicks.length > 0 && !debouncedSearch.trim() ? (
          picksHidden ? (
            <button type="button" onClick={togglePicks} className="self-start text-meta font-medium text-primary hover:underline">
              Show top picks ({topPicks.length})
            </button>
          ) : (
            <TopPicks
              compact
              jobs={topPicks as never[]}
              renderOpen={(job: { id: number }, children, className) => (
                <button
                  type="button"
                  className={cn(className, "w-full text-left")}
                  onClick={() => {
                    setSelectedId(job.id);
                    setSelectedIdx(jobs.findIndex((row) => row.id === job.id));
                  }}
                >
                  {children}
                </button>
              )}
              onApply={(job: { id: number; headline: string; source_url?: string | null }) =>
                notePostingOpened({ jobId: job.id, title: job.headline, company: "", url: job.source_url ?? null })
              }
              onHide={(job: QuickActionJob) => {
                quickActions.hide(job);
                if (selectedId === job.id) {
                  setSelectedId(null);
                  setSelectedIdx(-1);
                }
              }}
              onMarkApplied={user ? (job: QuickActionJob) => quickActions.markApplied.mutate(job) : undefined}
              taste={taste}
              likedIds={likedIds}
              onToggleLike={user ? (job: QuickActionJob) => toggleLike(job) : undefined}
              action={
                <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground" onClick={togglePicks}>
                  Hide
                </Button>
              }
            />
          )
        ) : null}

        <div className="flex min-w-0 flex-col gap-4 md:h-[calc(100vh-15.5rem)] md:min-h-[520px] md:flex-row">
          <div
            className={cn(
              "min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card md:w-[400px] md:shrink-0",
              selectedId ? "hidden md:flex" : "flex w-full",
            )}
          >
            {searchParams.get("coverage") === "1" && coverageBanner && (
              <div
                className={`m-3 mb-0 rounded-lg border px-3 py-2 text-xs ${
                  coverageBanner.tone === "warning"
                    ? "border-warning/30 bg-warning-soft text-warning"
                    : "border-primary/30 bg-primary/5 text-muted-foreground"
                }`}
              >
                <p className="font-medium text-foreground">{coverageBanner.title}</p>
                <p className="mt-1">{coverageBanner.body}</p>
              </div>
            )}
            {searchFallbackMode !== "none" && (
              <div className="m-3 mb-0 rounded-lg border border-primary/20 bg-brand-soft px-3 py-2 text-xs text-muted-foreground">
                {fallbackDescription(searchFallbackMode)}
              </div>
            )}
            {!isLoading && isFetching && (
              <div className="h-0.5 w-full overflow-hidden bg-muted" aria-label="Refreshing results">
                <div className="h-full w-1/3 animate-[shimmer_1.2s_ease-in-out_infinite] bg-primary/60" />
              </div>
            )}
            {isLoading ? (
              <div className="divide-y divide-border/60">
                {[...Array(7)].map((_, i) => (
                  <div key={i} className="flex gap-3 px-4 py-4">
                    <div className="h-9 w-9 animate-pulse rounded-lg bg-muted" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-3/4 animate-pulse rounded bg-muted" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
                    </div>
                  </div>
                ))}
              </div>
            ) : jobsError ? (
              <div className="m-3 space-y-3 rounded-lg border border-destructive/30 bg-danger-soft p-4 text-sm">
                <div>
                  <p className="font-medium text-destructive">Jobs could not be loaded</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {jobsError instanceof Error ? jobsError.message : "The jobs query failed unexpectedly."}
                  </p>
                </div>
                <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void refetchJobs()}>
                  <RotateCcw className="h-3.5 w-3.5" /> Retry
                </Button>
              </div>
            ) : jobs.length === 0 ? (
              <div className="space-y-3 px-6 py-16 text-center">
                <Search className="mx-auto h-8 w-8 text-muted-foreground/50" />
                <p className="text-sm font-medium">
                  {(roleCounts.data?.scanned ?? 0) === 0
                    ? "No active jobs are available yet"
                    : debouncedSearch.trim()
                      ? `No results for “${debouncedSearch.trim()}”`
                      : "No jobs match these filters"}
                </p>
                <p className="mx-auto max-w-md text-xs text-muted-foreground">
                  {(roleCounts.data?.scanned ?? 0) === 0
                    ? "Connected sources are still being populated. Try again after the next ingestion cycle."
                    : searchParams.get("coverage") === "1" && coverageBanner
                      ? coverageBanner.body
                      : debouncedSearch.trim()
                        ? activeSearchCount === 0
                          ? "Try a broader title or company name, or clear the search."
                          : searchCoverage?.visibleCount === 0
                            ? "Current matches were excluded by the software-role trust filters."
                            : "Try clearing the search or resetting filters."
                        : "Reset the filters to return to the recommended For You view."}
                </p>
                {(roleCounts.data?.scanned ?? 0) > 0 ? (
                  <div className="flex justify-center gap-2">
                    {debouncedSearch.trim() ? (
                      <Button variant="outline" size="sm" onClick={() => setSearch("")}>
                        Clear search
                      </Button>
                    ) : null}
                    {postedWithin !== "any" ? (
                      <Button variant="outline" size="sm" onClick={() => { setPostedWithin("any"); setPage(0); }}>
                        Show older roles
                      </Button>
                    ) : null}
                    <Button size="sm" onClick={clearFilters}>Reset filters</Button>
                  </div>
                ) : null}
              </div>
            ) : (
              <>
                <ScrollArea className="flex-1" ref={listRef}>
                  <div>
                    {jobs.map((job, idx) => {
                      const canonical = normalizeCompanyName(job.company_canonical || job.employer_name);
                      const stage = effectiveCareerStage(job.career_stage, job.career_stage_confidence);
                      const suitability = suitabilityByJobId[job.id];
                      const publishedAt = textField(job, "published_at");
                      const applyUrl = applyHref({ headline: textField(job, "headline"), source_url: textField(job, "source_url") });
                      const group = sortBy === "newest" ? freshnessGroup(publishedAt) : null;
                      const previous = idx > 0 ? jobs[idx - 1] : null;
                      const showHeader =
                        group !== null &&
                        (previous === null || freshnessGroup(textField(previous, "published_at")) !== group);
                      const employer = companyDisplayName(job.company_canonical, job.employer_name);
                      return (
                        <Fragment key={job.id}>
                        {showHeader ? (
                          <div className="sticky top-0 z-10 border-b border-border/60 bg-card/95 px-4 py-1.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur">
                            {FRESHNESS_LABELS[group]}
                          </div>
                        ) : null}
                        <JobListCard
                          job={{
                            id: job.id,
                            headline: job.headline,
                            headline_en: job.headline_en,
                            lang: job.lang,
                            municipality: job.municipality,
                            remote_flag: job.remote_flag,
                            company_tier: job.company_tier,
                            application_deadline: job.application_deadline,
                            published_at: publishedAt,
                            reason_codes: Array.isArray(job.reason_codes) ? (job.reason_codes as string[]) : null,
                          }}
                          applyUrl={applyUrl}
                          onApply={() =>
                            notePostingOpened({ jobId: Number(textField(job, "id")), title: textField(job, "headline") ?? "", company: employer, url: applyUrl })
                          }
                          displayEmployer={employer}
                          careerLabel={joinLabels(experienceLabel(experienceTierFromRow(job)) ?? listCareerLabel(lens, earlyCareerBucket(job), stage), eligibilityNote(job))}
                          visa={jobVisa(job)}
                          pick={topPick(job)}
                          sectorLabel={(() => {
                            const target = targetCompanyFor(job);
                            return target ? sectorLabel(target.sectors[0]) : null;
                          })()}
                          isSelected={job.id === selectedId}
                          isSeen={seenJobIds.has(job.id)}
                          isApplied={appliedJobIds.has(job.id)}
                          trackedStatus={trackedStatusByJobId[job.id]}
                          watched={watchedSet.has(canonical)}
                          fit={activeAtsResume?.parsed_text && suitability ? suitability : null}
                          onOpen={() => {
                            setSelectedId(job.id);
                            setSelectedIdx(idx);
                          }}
                          onHide={() => {
                            hideJobId(job.id);
                            void pushFeedbackEvent({
                              signalType: "hide",
                              jobId: job.id,
                              employerName: job.company_canonical || job.employer_name,
                              roleFamily: job.role_family,
                              sourceUrl: job.source_url,
                            });
                          }}
                        />
                        </Fragment>
                      );
                    })}
                  </div>
                </ScrollArea>

                {totalPages > 1 && (
                  <div className="flex items-center justify-between gap-2 border-t border-border/60 px-3 py-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Previous page"
                      disabled={page === 0}
                      onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                      className="h-7 w-7 p-0"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      Page {page + 1} of {totalPages}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Next page"
                      disabled={page >= totalPages - 1}
                      onClick={() => setPage((prev) => Math.min(totalPages - 1, prev + 1))}
                      className="h-7 w-7 p-0"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
                <p className="hidden border-t border-border/60 px-4 py-2 text-center text-2xs text-muted-foreground lg:block">
                  <kbd className="font-sans">↑</kbd> <kbd className="font-sans">↓</kbd> to move · Enter to open · Esc to close
                </p>
              </>
            )}
          </div>

          {!selectedId && (
            <div className="hidden min-w-0 flex-1 items-center justify-center rounded-xl border border-dashed border-border bg-card/50 p-8 md:flex">
              <div className="max-w-sm text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-primary">
                  <FileText className="h-5 w-5" />
                </span>
                <p className="mt-4 text-base font-semibold text-foreground">Pick a role</p>
                {!tipDismissed ? (
                  <div className="mt-6 rounded-lg border border-border bg-card p-3 text-left text-xs text-muted-foreground shadow-card">
                    <div className="flex items-start gap-2">
                      <span className="font-medium text-foreground">Tip</span>
                      <span className="flex-1">
                        The SweJobs browser extension logs applications from LinkedIn, Greenhouse, Lever and other career pages in two clicks.
                      </span>
                      <button
                        type="button"
                        className="shrink-0 text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          window.localStorage.setItem("swejobs.explore.tip-dismissed", "true");
                          setTipDismissed(true);
                        }}
                        aria-label="Dismiss explore tip"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          <AnimatePresence>
            {selectedId && detailLoading && (
              <motion.div
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8 }}
                className="min-h-[50vh] min-w-0 flex-1 space-y-4 rounded-lg border border-border/40 bg-card p-5 md:min-h-0"
              >
                <Skeleton className="h-7 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-48 w-full" />
              </motion.div>
            )}
            {selectedId && detailIsError && (
              <motion.div
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8 }}
                className="min-h-[50vh] min-w-0 flex-1 items-center justify-center rounded-lg border border-destructive/30 bg-destructive/5 p-6 md:min-h-0"
              >
                <div className="max-w-sm text-center">
                  <p className="text-sm font-medium">This job could not be opened</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    It may have expired or the detail query may have failed.
                  </p>
                  <div className="mt-4 flex justify-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => void refetchDetail()}>Retry</Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectedId(null);
                        setSelectedIdx(-1);
                      }}
                    >
                      Close
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
            {selectedId && detail && (
              <motion.div
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8 }}
                transition={{ duration: 0.15 }}
                className="h-[calc(100vh-9rem)] min-w-0 flex-1 overflow-hidden rounded-xl border border-border bg-card shadow-card md:h-auto"
              >
                <ScrollArea className="h-full">
                  <div className="space-y-6 p-5 sm:p-7">
                    <div className="flex items-start gap-4">
                      <CompanyAvatar name={detailDisplayEmployer || detail.headline} size="md" className="hidden sm:flex" />
                      <div className="min-w-0 flex-1">
                        <h2 className="text-title">
                          {jobDisplayTitle(detail)}
                        </h2>
                        <p className="mt-1 text-meta text-muted-foreground">
                          {detailDisplayEmployer ? <span className="font-medium text-foreground/80">{detailDisplayEmployer}</span> : null}
                          {jobDisplayTitle(detail) !== detail.headline ? (
                            <span title="Original title">
                              <span aria-hidden className="text-muted-foreground/60"> · </span>
                              {detail.headline}
                            </span>
                          ) : null}
                        </p>
                        <div className="mt-2">
                          <JobFlagTags reasonCodes={detail.reason_codes as string[] | null | undefined} />
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Close job details"
                        className="-mr-2 -mt-1 h-8 w-8 shrink-0 text-muted-foreground"
                        onClick={() => {
                          setSelectedId(null);
                          setSelectedIdx(-1);
                        }}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>

                    {applyLink(detail)?.generic ? (
                      <p className="text-meta text-muted-foreground">
                        This ad only links {detailDisplayEmployer ?? "the employer"}'s careers page, so Apply searches that site for this exact role.
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-2">
                      <ApplyButton
                        key={detail.id}
                        className="px-5"
                        job={{
                          id: detail.id,
                          headline: detail.headline,
                          title: jobDisplayTitle(detail),
                          company: detailDisplayEmployer || detail.employer_name || "",
                          source_name: (detail as { source_name?: string | null }).source_name ?? null,
                          source_url: detail.source_url,
                        }}
                        userId={user?.id}
                        applied={appliedJobIds.has(detail.id)}
                        onMarkApplied={user && detailTarget ? () => upsertTracking.mutate({ status: "applied", notes, target: detailTarget }) : undefined}
                        onOpenPosting={() => {
                          if (!detailTarget) return;
                          setReachNudgeId(detailTarget.jobId);
                          notePostingOpened({
                            jobId: detailTarget.jobId,
                            title: detailTarget.title,
                            company: detailDisplayEmployer || detailTarget.company,
                            url: detailTarget.url,
                          });
                        }}
                      />
                      {user && (
                        <>
                          <Button
                            variant={tracking?.status === "saved" ? "secondary" : "outline"}
                            onClick={() => detailTarget && upsertTracking.mutate({ status: "saved", notes, target: detailTarget })}
                            disabled={upsertTracking.isPending}
                          >
                            <Bookmark className={cn(tracking?.status === "saved" && "fill-current")} />
                            {tracking?.status === "saved" ? "Saved" : "Save"}
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => detailTarget && upsertTracking.mutate({ status: "applied", notes, target: detailTarget })}
                            disabled={upsertTracking.isPending || (selectedId != null && appliedJobIds.has(selectedId))}
                          >
                            <CheckCircle2 className={cn(selectedId && appliedJobIds.has(selectedId) && "text-success")} />
                            {selectedId && appliedJobIds.has(selectedId) ? "Applied" : "I applied"}
                          </Button>
                        </>
                      )}
                      {user ? (
                        <LikeButton
                          withLabel
                          className="h-9 px-3 text-sm"
                          liked={likedIds.has(detail.id)}
                          title={jobDisplayTitle(detail)}
                          onToggle={() =>
                            toggleLike({ id: detail.id, headline: detail.headline, employer_name: detail.employer_name, source_url: detail.source_url, role_family: detail.role_family })
                          }
                        />
                      ) : null}
                      <Button
                        variant="ghost"
                        className="text-muted-foreground"
                        onClick={() => {
                          quickActions.hide({ id: detail.id, headline: detail.headline, employer_name: detail.employer_name, source_url: detail.source_url, role_family: detail.role_family });
                          setSelectedId(null);
                          setSelectedIdx(-1);
                        }}
                      >
                        <EyeOff /> Not relevant
                      </Button>
                      <PrepareWithClaudeButton
                        job={{ id: detail.id, headline: detail.headline, title: jobDisplayTitle(detail), company: detailDisplayEmployer || detail.employer_name || "" }}
                      />
                      <div className="ml-auto flex items-center gap-1">
                        {user && detailDisplayEmployer && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Follow this company"
                            aria-label={`Follow ${detailDisplayEmployer}`}
                            className="text-muted-foreground"
                            onClick={() => watchCompany.mutate(detail.company_canonical || detailDisplayEmployer)}
                          >
                            <Star />
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-border pt-5">
                      <JobKeyFacts
                        deadline={detail.application_deadline}
                        publishedAt={detail.published_at}
                        location={detail.municipality}
                        remote={detail.remote_flag}
                        language={detail.lang ? languageLabel(detail.lang) : null}
                        experience={experienceLabel(experienceTierFromRow(detail)) ?? null}
                        visa={jobVisa(detail)}
                        via={publicBoardVia(detail)}
                        employmentType={detail.employment_type}
                        stack={stackFromTags(detailTags ?? [])}
                        deadlineAction={(() => {
                          const event = deadlineCalendarEvent(detail.application_deadline, {
                            title: `${jobDisplayTitle(detail)}${detailDisplayEmployer ? ` at ${detailDisplayEmployer}` : ""}`,
                            url: detail.source_url,
                            uid: `job-${detail.id}`,
                          });
                          return event ? <AddToCalendar event={event} /> : null;
                        })()}
                      />
                    </div>

                    {selectedId && appliedFeedbackJobId === selectedId ? (
                      <p className="text-xs text-success">
                        Added to Applications.{" "}
                        <Link to="/applications" className="underline">
                          View →
                        </Link>
                      </p>
                    ) : null}

                    {user && selectedId && tracking?.status === "applied" && !appliedJobIds.has(selectedId) ? (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>This role is marked applied in Explore but not in Applications.</span>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => clearAppliedMarkMutation.mutate()}
                          disabled={clearAppliedMarkMutation.isPending}
                        >
                          Clear applied mark
                        </Button>
                      </div>
                    ) : null}

                    {detailRestrictions.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {detailRestrictions.map((restriction) => (
                          <Badge key={restriction} variant="outline" className="border-warning/30 text-xs font-normal text-warning">
                            {restriction}
                          </Badge>
                        ))}
                      </div>
                    ) : null}

                    {activeAtsResume?.parsed_text && detailSuitability ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <FitIndicator label={detailSuitability.label} score={detailSuitability.score} />
                        {detailFitReason ? (
                          <span className="text-xs text-muted-foreground">— {detailFitReason}</span>
                        ) : null}
                      </div>
                    ) : null}

                    {user && !activeAtsResume?.parsed_text ? (
                      <Button size="sm" variant="ghost" className="-ml-2 gap-1.5 text-muted-foreground" onClick={() => setResumeUploadOpen(true)}>
                        <FileUp className="h-3.5 w-3.5" /> Check your fit
                      </Button>
                    ) : null}

                    {detailAtsResult && detailAtsResult.keywordCount > 0 ? (
                      <Collapsible open={showAtsDetails} onOpenChange={setShowAtsDetails}>
                        <div className="rounded-lg border border-border bg-muted/30 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-foreground">Keyword match</p>
                              <p className="text-xs text-muted-foreground">
                                Résumé keyword match: <span className="font-semibold text-foreground">{detailAtsResult.score}%</span>
                              </p>
                            </div>
                            <CollapsibleTrigger asChild>
                              <Button variant="outline" size="sm" className="h-7 gap-1.5 px-2 text-xs">
                                {showAtsDetails ? "Hide keyword analysis" : "Show keyword analysis"}
                                <ChevronsUpDown className="h-3.5 w-3.5" />
                              </Button>
                            </CollapsibleTrigger>
                          </div>
                          <CollapsibleContent className="space-y-3 pt-3">
                            <div className="flex flex-wrap gap-1.5 text-[10px]">
                              <Badge variant="secondary">
                                Career stage: {effectiveCareerStage(detail.career_stage, detail.career_stage_confidence)}
                              </Badge>
                              {detailRestrictions.length === 0 ? (
                                <Badge variant="outline" className="border-success/30 text-success">
                                  No detected restrictions
                                </Badge>
                              ) : null}
                            </div>
                            {(visibleMatchedKeywords.length > 0 || visibleMissingKeywords.length > 0) && (
                              <div className="grid gap-3 md:grid-cols-2">
                                <div>
                                  <p className="mb-1 text-[11px] font-medium text-success">Keywords found</p>
                                  <div className="flex flex-wrap gap-1">
                                    {visibleMatchedKeywords.length > 0 ? (
                                      visibleMatchedKeywords.map((keyword) => (
                                        <Badge key={keyword} variant="secondary" className="text-[10px] font-normal">
                                          {keyword}
                                        </Badge>
                                      ))
                                    ) : (
                                      <span className="text-[11px] text-muted-foreground">No direct keyword matches yet</span>
                                    )}
                                  </div>
                                </div>
                                <div>
                                  <p className="mb-1 text-[11px] font-medium text-warning">Keyword gaps</p>
                                  <div className="flex flex-wrap gap-1">
                                    {visibleMissingKeywords.length > 0 ? (
                                      visibleMissingKeywords.map((keyword) => (
                                        <Badge key={keyword} variant="outline" className="text-[10px] font-normal">
                                          {keyword}
                                        </Badge>
                                      ))
                                    ) : (
                                      <span className="text-[11px] text-muted-foreground">No obvious keyword gaps</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}
                            <p className="text-[11px] text-muted-foreground">
                              Keyword overlap supports your decision; it does not predict hiring outcomes.
                            </p>
                            <div>
                              <p className="mb-1 text-xs text-muted-foreground">All matched keywords</p>
                              <div className="flex flex-wrap gap-1">
                                {detailAtsResult.matchedKeywords.slice(0, 10).map((keyword) => (
                                  <Badge key={keyword} variant="secondary" className="text-[10px] font-normal">
                                    {keyword}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                            <div>
                              <p className="mb-1 text-xs text-muted-foreground">All missing keywords</p>
                              <div className="flex flex-wrap gap-1">
                                {detailAtsResult.missingKeywords.slice(0, 10).map((keyword) => (
                                  <Badge key={keyword} variant="outline" className="text-[10px] font-normal">
                                    {keyword}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          </CollapsibleContent>
                        </div>
                      </Collapsible>
                    ) : null}

                    <ReachHumanCard
                      key={detail.id}
                      jobId={detail.id}
                      sourceName={(detail as { source_name?: string | null }).source_name ?? null}
                      sourceUrl={detail.source_url}
                      description={detail.description}
                      company={detailDisplayEmployer || detail.employer_name || ""}
                      role={jobDisplayTitle(detail)}
                      userId={user?.id}
                      nudge={reachNudgeId === detail.id || appliedJobIds.has(detail.id)}
                    />

                    <section ref={descriptionRef} className="scroll-mt-4 space-y-3 border-t border-border pt-5" aria-label="Job description">
                      <h3 className="text-heading">About the role</h3>
                      <TranslatableDescription
                        description={detail.description}
                        descriptionEn={detail.description_en}
                        lang={detail.lang}
                      />
                    </section>

                    {user ? (
                      <section className="border-t border-border pt-5">
                        {showNotes || notes ? (
                          <Textarea
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                            placeholder="Your notes on this role"
                            aria-label="Your notes"
                            rows={3}
                            className="text-sm"
                            autoFocus={showNotes && !notes}
                          />
                        ) : (
                          <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={() => setShowNotes(true)}>
                            Add note
                          </Button>
                        )}
                      </section>
                    ) : null}

                  </div>
                </ScrollArea>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      {applyPrompt ? (
        <ApplyPromptBar
          pending={applyPrompt}
          busy={upsertTracking.isPending}
          onApplied={() => answerApplyPrompt("applied")}
          onNotForMe={() => answerApplyPrompt("not_for_me")}
          onLater={() => answerApplyPrompt("later")}
          onDismiss={() => answerApplyPrompt("dismiss")}
        />
      ) : null}
      {user ? (
        <ResumeUploadDialog
          open={resumeUploadOpen}
          onOpenChange={setResumeUploadOpen}
          userId={user.id}
          makeDefault={(atsResumes?.length ?? 0) === 0}
          onUploaded={async (resume) => {
            await qc.invalidateQueries({ queryKey: ["ats-resumes", user.id] });
            setSelectedAtsResumeId(resume.id);
          }}
        />
      ) : null}
    </AppLayout>
  );
}
