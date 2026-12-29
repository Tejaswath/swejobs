import { Fragment, useEffect, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchTagsForJobs } from "@/lib/jobTagRows";
import {
  ArrowRightLeft,
  ClipboardList,
  Copy,
  ExternalLink,
  FileDown,
  FileSearch,
  LayoutGrid,
  List as ListIcon,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Users,
} from "lucide-react";

import { AppLayout } from "@/components/AppLayout";
import { CompanyAvatar } from "@/components/shell/CompanyAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import {
  type AtsScanResult,
  extractKeywordsFromJobText,
  jobRecordToAtsKeywordInput,
  matchResumeToJob,
  runAtsScan,
} from "@/lib/ats";
import {
  companyRegistry,
} from "@/lib/companyRegistry";
import {
  APPLICATION_STATUSES,
  STATUS_COLORS,
  STATUS_LABELS,
  buildSweJobsApplication,
  type ApplicationInsert,
  type ApplicationMomentumFilter,
  type ApplicationRow,
  type ApplicationSort,
  type ApplicationStatus,
  sweJobsApplicationRequestId,
  computeApplicationMetrics,
  computeApplicationMomentum,
  formatApplicationDate,
  formatApplicationDateInput,
  isArchivedApplication,
  matchesApplicationMomentum,
} from "@/lib/applications";
import { computeWeeklyFunnelSummary } from "@/lib/applicationFunnel";
import { DEFAULT_COVER_LETTER_TEMPLATE, renderCoverLetter } from "@/lib/coverLetter";
import { getUserProfile } from "@/lib/profile";
import { resetTrackedJobAfterApplicationDelete } from "@/lib/trackedJobsSync";
import {
  PIPELINE_STAGES,
  countByStage,
  defaultPipelineView,
  isTypingTarget,
  nextActionLabel,
  normalizePipelineTab,
  quickStats,
  responseRateReady,
  sortByStage,
  stageForStatus,
  type PipelineTab,
} from "@/lib/pipeline";
import { SavedJobsPanel } from "@/components/pipeline/SavedJobsPanel";
import { PipelineBoard } from "@/components/pipeline/PipelineBoard";
import { useMarkSavedApplied } from "@/hooks/useSavedJobActions";
import { PeopleSheet, type PeopleApplication } from "@/components/people/PeopleSheet";
import { PIPELINE_TRACKED_STATUSES, useTrackedJobs } from "@/hooks/useTrackedJobs";
import { getErrorMessage, toDisplayError } from "@/lib/errors";
import { downloadCSV } from "@/lib/export";
import {
  buildUrlLookupCandidates,
  canonicalizeJobUrl,
  hostLookupIlikePatterns,
  selectBestSimilarUrlMatch,
} from "@/lib/jobUrlMatching";
import {
  deriveResumeLabel,
  MAX_RESUMES_PER_USER,
  uploadResumeVersion,
} from "@/lib/resumes";
import { cn } from "@/lib/utils";
import { safeExternalHref } from "@/lib/safeUrl";

const PAGE_SIZE_OPTIONS = ["25", "50", "100"] as const;
const PIPELINE_VIEW_KEY = "swejobs.pipeline.view";
const RESUME_NONE = "__none";

type FilterStatus = "all" | ApplicationStatus;
type ResumeVersion = Tables<"resume_versions">;
type JobTag = { job_id: number; tag: string };
type JobSummary = {
  id: number;
  headline: string;
  description: string | null;
  headline_en?: string | null;
  description_en?: string | null;
  lang?: string | null;
  occupation_label?: string | null;
};
type UrlMatchJob = { id: number; headline: string; employer_name: string | null; source_url: string | null };
type StatusTimelineEntry = { status: ApplicationStatus; at: string };
type TrackedAppliedRow = {
  job_id: number;
  status: string;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
  jobs: { id: number; headline: string; employer_name: string | null; source_url: string | null } | null;
};

type ApplicationFormState = {
  company: string;
  job_title: string;
  status: ApplicationStatus;
  job_url: string;
  applied_at: string;
  job_id: number | null;
  resume_version_id: string;
  ats_job_description: string;
  notes: string;
};

const SORT_OPTIONS: Array<{ value: ApplicationSort; label: string }> = [
  { value: "applied_desc", label: "Applied date (newest)" },
  { value: "applied_asc", label: "Applied date (oldest)" },
  { value: "company_asc", label: "Company (A-Z)" },
  { value: "company_desc", label: "Company (Z-A)" },
  { value: "status", label: "Status" },
  { value: "ats_desc", label: "ATS score (highest)" },
  { value: "ats_asc", label: "ATS score (lowest)" },
];

function toAppliedAtIso(dateValue: string) {
  return new Date(`${dateValue}T12:00:00`).toISOString();
}

function emptyFormState(defaultResumeId = ""): ApplicationFormState {
  return {
    company: "",
    job_title: "",
    status: "applied",
    job_url: "",
    applied_at: formatApplicationDateInput(new Date().toISOString()),
    job_id: null,
    resume_version_id: defaultResumeId || RESUME_NONE,
    ats_job_description: "",
    notes: "",
  };
}

function buildFormState(application: ApplicationRow, resumeVersions: ResumeVersion[]): ApplicationFormState {
  const matchingResumeVersion = application.resume_version_id
    ? resumeVersions.find((resumeVersion) => resumeVersion.id === application.resume_version_id)
    : null;

  return {
    company: application.company,
    job_title: application.job_title,
    status: application.status as ApplicationStatus,
    job_url: application.job_url,
    applied_at: formatApplicationDateInput(application.applied_at),
    job_id: application.job_id,
    resume_version_id: matchingResumeVersion?.storage_path ? matchingResumeVersion.id : RESUME_NONE,
    ats_job_description: application.ats_job_description ?? "",
    notes: application.notes ?? "",
  };
}

function compareApplications(a: ApplicationRow, b: ApplicationRow, sort: ApplicationSort) {
  if (sort === "applied_asc") {
    const diff = a.applied_at.localeCompare(b.applied_at);
    if (diff !== 0) return diff;
  }
  if (sort === "company_asc") {
    const diff = a.company.localeCompare(b.company, "sv");
    if (diff !== 0) return diff;
  }
  if (sort === "company_desc") {
    const diff = b.company.localeCompare(a.company, "sv");
    if (diff !== 0) return diff;
  }
  if (sort === "ats_desc") {
    const diff = (b.ats_score ?? -1) - (a.ats_score ?? -1);
    if (diff !== 0) return diff;
  }
  if (sort === "ats_asc") {
    const diff = (a.ats_score ?? 101) - (b.ats_score ?? 101);
    if (diff !== 0) return diff;
  }
  if (sort === "status") {
    const statusCompare = a.status.localeCompare(b.status, "sv");
    if (statusCompare !== 0) return statusCompare;
  }
  const appliedCompare = b.applied_at.localeCompare(a.applied_at);
  if (appliedCompare !== 0) return appliedCompare;
  return b.id.localeCompare(a.id, "sv");
}

function daysSinceApplied(value: string | null | undefined): number | null {
  if (!value) return null;
  const appliedAt = new Date(value);
  if (Number.isNaN(appliedAt.getTime())) return null;
  const now = new Date();
  const diff = now.getTime() - appliedAt.getTime();
  if (diff < 0) return 0;
  return Math.floor(diff / 86_400_000);
}

function formatDaysSinceApplied(value: string | null | undefined): string {
  const days = daysSinceApplied(value);
  if (days == null) return "—";
  if (days < 7) return `${days}d`;
  return `${Math.floor(days / 7)}w`;
}

function parseStatusHistory(value: Json | null | undefined): StatusTimelineEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const record = item as Record<string, unknown>;
      const status = record.status;
      const at = record.at;
      if (typeof status !== "string" || typeof at !== "string") return null;
      if (!APPLICATION_STATUSES.includes(status as ApplicationStatus)) return null;
      return { status: status as ApplicationStatus, at };
    })
    .filter((entry): entry is StatusTimelineEntry => Boolean(entry));
}

function createStatusHistory(status: ApplicationStatus, at: string): StatusTimelineEntry[] {
  return [{ status, at }];
}

function appendStatusHistory(
  current: Json | null | undefined,
  nextStatus: ApplicationStatus,
  at: string = new Date().toISOString(),
): StatusTimelineEntry[] {
  const timeline = parseStatusHistory(current);
  const last = timeline[timeline.length - 1];
  if (last && last.status === nextStatus) {
    return timeline;
  }
  return [...timeline, { status: nextStatus, at }];
}

function formatStatusHistoryTimestamp(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("sv-SE", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildAtsPersistencePayload(result: AtsScanResult, source: "job_tags" | "job_description") {
  return {
    ats_score: result.score,
    ats_keywords_json: {
      matched: result.matchedKeywords,
      missing: result.missingKeywords,
      tracked_missing: result.trackedMissingKeywords,
      source,
      scanned_at: new Date().toISOString(),
    },
  };
}

function matchesSearch(application: ApplicationRow, query: string) {
  if (!query) return true;
  const haystack = [application.company, application.job_title, application.job_url, application.resume_label ?? ""]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function buildResumeSnapshot(
  resumeVersions: ResumeVersion[],
  application: ApplicationRow | null,
  selectedResumeId: string,
) {
  if (selectedResumeId && selectedResumeId !== RESUME_NONE) {
    const selectedResume = resumeVersions.find((resumeVersion) => resumeVersion.id === selectedResumeId);
    if (!selectedResume) {
      throw new Error("Selected resume could not be found.");
    }

    return {
      resume_version_id: selectedResume.id,
      resume_label: selectedResume.label,
    };
  }

  return {
    resume_version_id: null,
    resume_label:
      application && !application.resume_version_id && application.resume_label
        ? application.resume_label
        : "",
  };
}

function domainFromUrl(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, "").toLowerCase();
  } catch (_error) {
    return "";
  }
}

function companyFromCareerPageDomain(url: string): string | null {
  const pastedDomain = domainFromUrl(url);
  if (!pastedDomain) return null;

  for (const entry of companyRegistry) {
    if (!entry.career_page_url) continue;
    const careerDomain = domainFromUrl(entry.career_page_url);
    if (!careerDomain) continue;
    if (pastedDomain === careerDomain || pastedDomain.endsWith(`.${careerDomain}`)) {
      return entry.display_name;
    }
  }

  return null;
}

async function fetchExternalJobTitle(url: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.functions.invoke("extract-job-title", {
      body: { url },
    });

    if (error) return null;
    const title = typeof data?.title === "string" ? data.title.trim() : "";
    return title || null;
  } catch (_error) {
    return null;
  }
}

export default function Applications() {
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const resumeUploadInputRef = useRef<HTMLInputElement | null>(null);
  const handledPrefillRef = useRef<string | null>(null);
  const handledStatusParamRef = useRef<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [peopleApplication, setPeopleApplication] = useState<PeopleApplication | null>(null);
  const [editingApplication, setEditingApplication] = useState<ApplicationRow | null>(null);
  const [form, setForm] = useState<ApplicationFormState>(emptyFormState());
  const [urlMatchNotice, setUrlMatchNotice] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("all");
  const [momentumFilter, setMomentumFilter] = useState<ApplicationMomentumFilter>("all");
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<ApplicationSort>("applied_desc");
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZE_OPTIONS)[number]>("25");
  const [page, setPage] = useState(0);
  const [selectedApplicationIds, setSelectedApplicationIds] = useState<string[]>([]);

  const [atsDialogOpen, setAtsDialogOpen] = useState(false);
  const [atsApplication, setAtsApplication] = useState<ApplicationRow | null>(null);
  const [atsResumeId, setAtsResumeId] = useState<string>(RESUME_NONE);
  const [manualJobDescription, setManualJobDescription] = useState("");
  const [atsResult, setAtsResult] = useState<AtsScanResult | null>(null);
  const [coverLetterDialogOpen, setCoverLetterDialogOpen] = useState(false);
  const [coverLetterText, setCoverLetterText] = useState("");
  const [coverLetterApplyUrl, setCoverLetterApplyUrl] = useState("");

  const debouncedSearch = useDebouncedValue(search, 275).trim().toLowerCase();

  useEffect(() => {
    document.title = "Pipeline | SweJobs";
  }, []);

  useEffect(() => {
    const statusParam = searchParams.get("status");
    if (!statusParam || handledStatusParamRef.current === statusParam) return;
    handledStatusParamRef.current = statusParam;
    if (APPLICATION_STATUSES.includes(statusParam as ApplicationStatus)) {
      setStatusFilter(statusParam as FilterStatus);
    }
  }, [searchParams]);

  const resumeVersionsQuery = useQuery({
    queryKey: ["resume-versions", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("resume_versions")
        .select(
          "id, user_id, label, is_default, parsed_text, storage_path, file_name, file_size_bytes, mime_type, " +
            "text_extracted_at, created_at, updated_at",
        )
        .eq("user_id", user!.id)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: true });
      if (error) throw toDisplayError(error, "Could not load your resume library.");
      return data ?? [];
    },
  });

  const applicationsQuery = useQuery({
    queryKey: ["applications", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("applications")
        .select(
          "id, user_id, request_id, job_id, company, job_title, job_url, status, applied_at, notes, resume_label, " +
            "resume_version_id, ats_score, ats_keywords_json, ats_job_description, status_history, created_at, updated_at",
        )
        .eq("user_id", user!.id)
        .order("applied_at", { ascending: false });
      if (error) throw toDisplayError(error, "Could not load your applications.");
      return data ?? [];
    },
  });

  const jobIds = useMemo(
    () => Array.from(new Set((applicationsQuery.data ?? []).map((application) => application.job_id).filter(Boolean))) as number[],
    [applicationsQuery.data],
  );

  const jobsQuery = useQuery({
    queryKey: ["application-jobs", jobIds.join(",")],
    enabled: jobIds.length > 0,
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs")
        .select("id, headline, description, headline_en, description_en, lang, occupation_label")
        .in("id", jobIds);
      if (error) throw toDisplayError(error, "Could not load linked job details.");
      return (data ?? []) as JobSummary[];
    },
  });

  const jobTagsQuery = useQuery({
    queryKey: ["application-job-tags", jobIds.join(",")],
    enabled: jobIds.length > 0,
    queryFn: async () => {
      try {
        return (await fetchTagsForJobs(jobIds, (ids) => supabase.from("job_tags").select("job_id, tag").in("job_id", ids))) as JobTag[];
      } catch (error) {
        throw toDisplayError(error, "Could not load job tags for ATS scans.");
      }
    },
  });

  const userSkillsQuery = useQuery({
    queryKey: ["user-skills", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_skills")
        .select("skill")
        .eq("user_id", user!.id);
      if (error) throw toDisplayError(error, "Could not load your tracked skills.");
      return (data ?? []).map((item) => item.skill);
    },
  });

  const jobsById = useMemo(() => {
    return (jobsQuery.data ?? []).reduce<Record<number, JobSummary>>((acc, job) => {
      acc[job.id] = job;
      return acc;
    }, {});
  }, [jobsQuery.data]);

  const tagsByJobId = useMemo(() => {
    return (jobTagsQuery.data ?? []).reduce<Record<number, string[]>>((acc, item) => {
      if (!acc[item.job_id]) acc[item.job_id] = [];
      acc[item.job_id].push(item.tag);
      return acc;
    }, {});
  }, [jobTagsQuery.data]);

  const formLinkedJobQuery = useQuery({
    queryKey: ["application-form-job", form.job_id],
    enabled: dialogOpen && !!form.job_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs")
        .select("id, headline, description, headline_en, description_en, lang, occupation_label")
        .eq("id", form.job_id!)
        .maybeSingle();
      if (error) throw toDisplayError(error, "Could not load the linked job for ATS preflight.");
      return data as JobSummary | null;
    },
  });

  const formLinkedJobTagsQuery = useQuery({
    queryKey: ["application-form-job-tags", form.job_id],
    enabled: dialogOpen && !!form.job_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("job_tags")
        .select("tag")
        .eq("job_id", form.job_id!);
      if (error) throw toDisplayError(error, "Could not load linked job tags for ATS preflight.");
      return (data ?? []).map((item) => item.tag);
    },
  });

  const availableResumes = (resumeVersionsQuery.data ?? []).filter((resumeVersion) => Boolean(resumeVersion.storage_path));
  const resumeLimitReached = (resumeVersionsQuery.data?.length ?? 0) >= MAX_RESUMES_PER_USER;
  const defaultResume = useMemo(
    () => availableResumes.find((resumeVersion) => resumeVersion.is_default) ?? availableResumes[0] ?? null,
    [availableResumes],
  );
  const defaultResumeId = defaultResume?.id ?? "";

  const preflightAts = useMemo(() => {
    if (!dialogOpen) return null;
    if (!form.resume_version_id || form.resume_version_id === RESUME_NONE) return null;
    const selectedResume = availableResumes.find((resumeVersion) => resumeVersion.id === form.resume_version_id);
    if (!selectedResume?.parsed_text) return null;

    const linkedJob = formLinkedJobQuery.data;
    const linkedTags = formLinkedJobTagsQuery.data ?? [];
    const result =
      linkedJob && form.job_id
        ? matchResumeToJob(jobRecordToAtsKeywordInput(linkedJob, linkedTags), {
            resumeText: selectedResume.parsed_text,
            trackedSkills: userSkillsQuery.data ?? [],
          })
        : runAtsScan({
            resumeText: selectedResume.parsed_text,
            targetKeywords: extractKeywordsFromJobText(form.ats_job_description, 35),
            trackedSkills: userSkillsQuery.data ?? [],
          });

    if (result.keywordCount === 0) return null;

    return {
      result,
      source: linkedJob && form.job_id ? ("linked_job" as const) : ("manual_description" as const),
    };
  }, [
    availableResumes,
    dialogOpen,
    form.ats_job_description,
    form.resume_version_id,
    formLinkedJobQuery.data,
    formLinkedJobTagsQuery.data,
    userSkillsQuery.data,
  ]);

  useEffect(() => {
    if (!user) return;
    const prefillJobId = searchParams.get("prefill_job_id");
    if (!prefillJobId || handledPrefillRef.current === prefillJobId) return;
    handledPrefillRef.current = prefillJobId;

    void (async () => {
      const jobId = Number(prefillJobId);
      if (!Number.isFinite(jobId)) return;

      const { data, error } = await supabase
        .from("jobs")
        .select("id, headline, employer_name, source_url")
        .eq("id", jobId)
        .maybeSingle();
      if (error || !data) return;

      setEditingApplication(null);
      setForm({
        ...emptyFormState(defaultResumeId),
        company: data.employer_name ?? "",
        job_title: data.headline,
        job_url: data.source_url ?? "",
        job_id: data.id,
      });
      setUrlMatchNotice("Prefilled from Explore.");
      setDialogOpen(true);
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("prefill_job_id");
        return next;
      }, { replace: true });
    })();
  }, [defaultResumeId, searchParams, setSearchParams, user]);

  const stage = normalizePipelineTab(searchParams.get("stage"));
  const selectStage = (next: PipelineTab) => {
    setStatusFilter("all");
    setMomentumFilter("all");
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        if (next === "all") params.delete("stage");
        else params.set("stage", next);
        return params;
      },
      { replace: true },
    );
  };
  const trackedJobsQuery = useTrackedJobs(user?.id);
  const markSavedApplied = useMarkSavedApplied();
  // The view you picked, if any; otherwise a list while there are few applications, a board after.
  const [pickedView, setPickedView] = useState<"board" | "list" | null>(() => {
    try {
      const stored = window.localStorage.getItem(PIPELINE_VIEW_KEY);
      if (stored === "board" || stored === "list") return stored;
    } catch {
      // ignore blocked storage
    }
    return null;
  });
  const view = pickedView ?? defaultPipelineView(applicationsQuery.data?.length ?? 0);
  const changeView = (next: "board" | "list") => {
    setPickedView(next);
    try {
      window.localStorage.setItem(PIPELINE_VIEW_KEY, next);
    } catch {
      // ignore blocked storage
    }
  };
  const savedCount = (trackedJobsQuery.data ?? []).filter((item) => !PIPELINE_TRACKED_STATUSES.has(item.status)).length;
  const stageCounts = useMemo(() => countByStage(applicationsQuery.data ?? [], savedCount), [applicationsQuery.data, savedCount]);
  const pipelineStats = useMemo(() => quickStats(applicationsQuery.data ?? []), [applicationsQuery.data]);

  const filteredApplications = useMemo(() => {
    const sorted = (applicationsQuery.data ?? [])
      .filter((application) => stage === "all" || stage === "saved" || stageForStatus(application.status) === stage)
      .filter((application) => (statusFilter === "all" ? true : application.status === statusFilter))
      .filter((application) => (
        stage === "closed" || statusFilter !== "all" || showArchived || !isArchivedApplication(application)
      ))
      .filter((application) => matchesApplicationMomentum(application, momentumFilter))
      .filter((application) => matchesSearch(application, debouncedSearch))
      .sort((a, b) => compareApplications(a, b, sort));
    // All stages at once: grouped by stage, your sort order inside each group.
    return stage === "all" ? (sortByStage(sorted as unknown as Array<{ status: string }>) as unknown as typeof sorted) : sorted;
  }, [applicationsQuery.data, debouncedSearch, momentumFilter, showArchived, sort, stage, statusFilter]);

  const applicationsById = useMemo(
    () => new Map((applicationsQuery.data ?? []).map((application) => [application.id, application])),
    [applicationsQuery.data],
  );

  const pageSizeValue = Number(pageSize);
  const totalPages = Math.max(1, Math.ceil(filteredApplications.length / pageSizeValue));

  useEffect(() => {
    setPage(0);
  }, [debouncedSearch, momentumFilter, showArchived, sort, statusFilter, pageSize]);

  useEffect(() => {
    if (page >= totalPages) {
      setPage(Math.max(0, totalPages - 1));
    }
  }, [page, totalPages]);

  useEffect(() => {
    const existingIds = new Set((applicationsQuery.data ?? []).map((application) => application.id));
    setSelectedApplicationIds((current) => current.filter((id) => existingIds.has(id)));
  }, [applicationsQuery.data]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        setEditingApplication(null);
        setForm(emptyFormState(defaultResumeId));
        setDialogOpen(true);
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [defaultResumeId]);

  const pageItems = useMemo(() => {
    const start = page * pageSizeValue;
    return filteredApplications.slice(start, start + pageSizeValue);
  }, [filteredApplications, page, pageSizeValue]);

  // Stage group headers count what the current filters leave, not every application.
  const visibleStageCounts = useMemo(
    () => countByStage(filteredApplications as unknown as Array<{ status: string }>, 0),
    [filteredApplications],
  );

  const selectedApplicationSet = useMemo(() => new Set(selectedApplicationIds), [selectedApplicationIds]);
  const selectedOnPage = useMemo(
    () => pageItems.map((application) => application.id).filter((id) => selectedApplicationSet.has(id)),
    [pageItems, selectedApplicationSet],
  );
  const allOnPageSelected = pageItems.length > 0 && selectedOnPage.length === pageItems.length;

  const toggleSelection = (id: string, checked: boolean) => {
    setSelectedApplicationIds((current) => {
      if (checked) {
        if (current.includes(id)) return current;
        return [...current, id];
      }
      return current.filter((value) => value !== id);
    });
  };

  const toggleSelectAllOnPage = (checked: boolean) => {
    const pageIds = pageItems.map((application) => application.id);
    setSelectedApplicationIds((current) => {
      if (checked) {
        const merged = new Set([...current, ...pageIds]);
        return Array.from(merged);
      }
      const pageIdSet = new Set(pageIds);
      return current.filter((id) => !pageIdSet.has(id));
    });
  };

  const metrics = useMemo(() => computeApplicationMetrics(applicationsQuery.data ?? []), [applicationsQuery.data]);
  const momentum = useMemo(
    () => computeApplicationMomentum(applicationsQuery.data ?? []),
    [applicationsQuery.data],
  );
  const weeklyFunnel = useMemo(
    () => computeWeeklyFunnelSummary(applicationsQuery.data ?? []),
    [applicationsQuery.data],
  );
  const weeklyFunnelTiles = useMemo(
    () =>
      [
        { key: "submitted", label: "Submitted this week", value: weeklyFunnel.submittedThisWeek },
        { key: "updates", label: "Status updates", value: weeklyFunnel.statusChangesThisWeek },
        { key: "responses", label: "Responses logged", value: weeklyFunnel.responsesThisWeek },
        { key: "followups", label: "Follow-ups due", value: weeklyFunnel.followUpDue },
      ].filter((tile) => tile.value > 0),
    [weeklyFunnel],
  );
  const editingStatusTimeline = useMemo(
    () => parseStatusHistory(editingApplication?.status_history),
    [editingApplication?.status_history],
  );

  const uploadResumeMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!user) throw new Error("Sign in required");
      return uploadResumeVersion({
        supabase,
        userId: user.id,
        file,
        label: deriveResumeLabel(file.name),
        isDefault: (resumeVersionsQuery.data?.length ?? 0) === 0,
        extractText: false,
      });
    },
    onSuccess: (resumeVersion) => {
      void qc.invalidateQueries({ queryKey: ["resume-versions", user?.id] });
      void qc.invalidateQueries({ queryKey: ["default-resume-for-ats", user?.id] });
      setForm((current) => ({ ...current, resume_version_id: resumeVersion.id }));
      toast({
        title: "Resume uploaded",
        description: resumeVersion.text_extracted_at
          ? "Attached and ready for ATS scans."
          : "Uploaded successfully. Text extraction was limited for this PDF.",
      });
    },
    onError: (error: unknown) => {
      toast({ title: "Could not upload resume", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const persistAtsMutation = useMutation({
    mutationFn: async (payload: {
      applicationId: string;
      result: AtsScanResult;
      source: "job_tags" | "job_description";
    }) => {
      const { error } = await supabase
        .from("applications")
        .update(buildAtsPersistencePayload(payload.result, payload.source))
        .eq("id", payload.applicationId);
      if (error) throw toDisplayError(error, "Could not save ATS results on this application.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["applications", user?.id] });
    },
    onError: (error: unknown) => {
      toast({ title: "Could not save ATS result", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const upsertMutation = useMutation({
    mutationFn: async (payload: ApplicationInsert & { id?: string }) => {
      const { id, ...values } = payload;
      if (id) {
        const { error } = await supabase.from("applications").update(values).eq("id", id);
        if (error) throw toDisplayError(error, "Could not update this application.");
        return;
      }

      const { error } = await supabase.from("applications").insert(values);
      if (error) throw toDisplayError(error, "Could not create this application.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["applications", user?.id] });
      toast({ title: editingApplication ? "Application updated" : "Application created" });
      setDialogOpen(false);
      setEditingApplication(null);
      setForm(emptyFormState(defaultResumeId));
    },
    onError: (error: unknown) => {
      toast({ title: "Error", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({
      id,
      status,
      statusHistory,
    }: {
      id: string;
      status: ApplicationStatus;
      statusHistory: Json | null | undefined;
    }) => {
      const payload = {
        status,
        status_history: appendStatusHistory(statusHistory, status),
      };
      const { error } = await supabase.from("applications").update(payload).eq("id", id);
      if (error) throw toDisplayError(error, "Could not update the application status.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["applications", user?.id] });
    },
    onError: (error: unknown) => {
      toast({ title: "Could not update status", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const application = applicationsById.get(id);
      const { error } = await supabase.from("applications").delete().eq("id", id);
      if (error) throw toDisplayError(error, "Could not delete this application.");
      if (user && application?.job_id) {
        await resetTrackedJobAfterApplicationDelete(supabase, user.id, [application.job_id]);
      }
    },
    onSuccess: (_data, deletedId) => {
      void qc.invalidateQueries({ queryKey: ["applications", user?.id] });
      void qc.invalidateQueries({ queryKey: ["tracked-statuses", user?.id] });
      void qc.invalidateQueries({ queryKey: ["applied-job-ids", user?.id] });
      void qc.invalidateQueries({ queryKey: ["all-tracked", user?.id] });
      void qc.invalidateQueries({ queryKey: ["overview-recent-activity", user?.id] });
      toast({ title: "Application deleted" });
      setSelectedApplicationIds((current) => current.filter((id) => id !== deletedId));
    },
    onError: (error: unknown) => {
      toast({ title: "Could not delete application", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const bulkStatusMutation = useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: ApplicationStatus }) => {
      const updates = ids
        .map((id) => {
          const application = applicationsById.get(id);
          if (!application) return null;
          return supabase
            .from("applications")
            .update({
              status,
              status_history: appendStatusHistory(application.status_history, status),
            })
            .eq("id", id);
        })
        .filter(Boolean);

      const results = await Promise.all(updates);
      const failed = results.find((result) => result?.error);
      if (failed?.error) throw toDisplayError(failed.error, "Could not update selected applications.");
    },
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: ["applications", user?.id] });
      toast({ title: `Updated ${variables.ids.length} applications` });
      setSelectedApplicationIds([]);
    },
    onError: (error: unknown) => {
      toast({ title: "Could not update selected applications", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const jobIds = ids
        .map((id) => applicationsById.get(id)?.job_id)
        .filter((jobId): jobId is number => typeof jobId === "number" && jobId > 0);
      const { error } = await supabase.from("applications").delete().in("id", ids);
      if (error) throw toDisplayError(error, "Could not delete selected applications.");
      if (user && jobIds.length > 0) {
        await resetTrackedJobAfterApplicationDelete(supabase, user.id, jobIds);
      }
    },
    onSuccess: (_data, ids) => {
      void qc.invalidateQueries({ queryKey: ["applications", user?.id] });
      void qc.invalidateQueries({ queryKey: ["tracked-statuses", user?.id] });
      void qc.invalidateQueries({ queryKey: ["applied-job-ids", user?.id] });
      void qc.invalidateQueries({ queryKey: ["all-tracked", user?.id] });
      void qc.invalidateQueries({ queryKey: ["overview-recent-activity", user?.id] });
      toast({ title: `Deleted ${ids.length} applications` });
      setSelectedApplicationIds([]);
    },
    onError: (error: unknown) => {
      toast({ title: "Could not delete selected applications", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const importSavedAppliedMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in required");
      const { data, error } = await supabase
        .from("tracked_jobs")
        .select("job_id, status, notes, created_at, updated_at, jobs!inner(id, headline, employer_name, source_url)")
        .eq("user_id", user.id)
        .eq("status", "applied");
      if (error) throw toDisplayError(error, "Could not load applied jobs from saved jobs.");

      const trackedRows = (data ?? []) as TrackedAppliedRow[];
      if (trackedRows.length === 0) {
        return { upserted: 0 };
      }

      const rows = trackedRows
        .map((tracked) => {
          if (!tracked.jobs) return null;
          const appliedAt = tracked.updated_at ?? tracked.created_at ?? new Date().toISOString();
          const base = buildSweJobsApplication({
            userId: user.id,
            jobId: tracked.jobs.id,
            company: tracked.jobs.employer_name ?? "Unknown company",
            jobTitle: tracked.jobs.headline,
            jobUrl: tracked.jobs.source_url,
          });

          return {
            ...base,
            status: "applied",
            applied_at: appliedAt,
            notes: tracked.notes ?? "",
            request_id: sweJobsApplicationRequestId(user.id, tracked.jobs.id),
            status_history: createStatusHistory("applied", appliedAt),
          } satisfies ApplicationInsert;
        })
        .filter((row): row is ApplicationInsert => Boolean(row));

      if (rows.length === 0) {
        return { upserted: 0 };
      }

      const { error: upsertError } = await supabase
        .from("applications")
        .upsert(rows, { onConflict: "user_id,request_id" });
      if (upsertError) throw toDisplayError(upsertError, "Could not import applications from saved jobs.");

      return { upserted: rows.length };
    },
    onSuccess: ({ upserted }) => {
      void qc.invalidateQueries({ queryKey: ["applications", user?.id] });
      toast({
        title: upserted > 0 ? `Imported ${upserted} application${upserted === 1 ? "" : "s"} from saved jobs` : "No applied saved jobs to import",
      });
    },
    onError: (error: unknown) => {
      toast({ title: "Could not import saved jobs", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  if (!loading && !user) return <Navigate to="/auth" replace />;

  const openCreateDialog = () => {
    setEditingApplication(null);
    setForm(emptyFormState(defaultResumeId));
    setUrlMatchNotice(null);
    setDialogOpen(true);
  };

  const openEditDialog = (application: ApplicationRow) => {
    setEditingApplication(application);
    setForm(buildFormState(application, resumeVersionsQuery.data ?? []));
    setUrlMatchNotice(null);
    setDialogOpen(true);
  };

  const openAtsDialog = (application: ApplicationRow) => {
    const preferredResumeId =
      (resumeVersionsQuery.data ?? []).find(
        (resumeVersion) =>
          resumeVersion.id === application.resume_version_id && Boolean(resumeVersion.storage_path),
      )?.id ??
      (resumeVersionsQuery.data ?? []).find(
        (resumeVersion) =>
          resumeVersion.label === application.resume_label && Boolean(resumeVersion.storage_path),
      )?.id ??
      defaultResumeId ??
      RESUME_NONE;

    setAtsApplication(application);
    setAtsResumeId(preferredResumeId || RESUME_NONE);
    setManualJobDescription("");
    setAtsResult(null);
    setAtsDialogOpen(true);
  };

  const handleGenerateCoverLetter = async () => {
    if (!user) return;
    if (!form.company.trim() || !form.job_title.trim()) {
      toast({ title: "Add company and title first", variant: "destructive" });
      return;
    }

    try {
      const profile = await getUserProfile(supabase, user.id);
      const letter = renderCoverLetter(
        DEFAULT_COVER_LETTER_TEMPLATE,
        { company: form.company.trim(), job_title: form.job_title.trim() },
        profile,
      );
      setCoverLetterText(letter);
      setCoverLetterApplyUrl(form.job_url.trim());
      setCoverLetterDialogOpen(true);
    } catch (error) {
      toast({
        title: "Could not generate cover letter",
        description: getErrorMessage(error),
        variant: "destructive",
      });
    }
  };

  const handleSubmit = () => {
    if (!user) return;
    if (!form.company.trim() || !form.job_title.trim()) {
      toast({ title: "Company and title are required", variant: "destructive" });
      return;
    }

    const resumeSnapshot = buildResumeSnapshot(resumeVersionsQuery.data ?? [], editingApplication, form.resume_version_id);
    const appliedAtIso = toAppliedAtIso(form.applied_at);
    const atsSnapshot = preflightAts
      ? buildAtsPersistencePayload(preflightAts.result, preflightAts.source)
      : {
          ats_score: editingApplication?.ats_score ?? null,
          ats_keywords_json: editingApplication?.ats_keywords_json ?? {},
        };
    const statusHistorySnapshot = editingApplication
      ? appendStatusHistory(editingApplication.status_history, form.status)
      : createStatusHistory(form.status, appliedAtIso);

    upsertMutation.mutate({
      id: editingApplication?.id,
      user_id: user.id,
      company: form.company.trim(),
      job_title: form.job_title.trim(),
      status: form.status,
      job_url: form.job_url.trim(),
      applied_at: appliedAtIso,
      resume_version_id: resumeSnapshot.resume_version_id,
      resume_label: resumeSnapshot.resume_label,
      notes: form.notes.trim(),
      source: editingApplication?.source ?? "manual",
      request_id: editingApplication?.request_id ?? null,
      job_id: form.job_id,
      ats_job_description: form.ats_job_description.trim() || null,
      status_history: statusHistorySnapshot,
      ...atsSnapshot,
    });
  };

  const exportApplications = () => {
    const rows = (applicationsQuery.data ?? []).map((application) => [
      application.company,
      application.job_title,
      STATUS_LABELS[application.status as ApplicationStatus] ?? application.status,
      application.job_url,
      application.applied_at,
      application.resume_label ?? "",
      application.source,
      application.ats_score ?? "",
      application.notes ?? "",
    ]);

    downloadCSV(
      "my_applications.csv",
      ["Company", "JobTitle", "Status", "JobURL", "AppliedAt", "ResumeUsed", "Source", "ATSScore", "Notes"],
      rows,
    );
    toast({ title: `Exported ${rows.length} applications` });
  };

  const handleResumeUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (resumeLimitReached) {
      toast({
        title: "Resume limit reached",
        description: `You can store up to ${MAX_RESUMES_PER_USER} resumes. Delete an older resume to upload a new PDF.`,
        variant: "destructive",
      });
      return;
    }
    await uploadResumeMutation.mutateAsync(file);
  };

  const runCurrentAtsScan = () => {
    if (!atsApplication) return;

    const resumeVersion = (resumeVersionsQuery.data ?? []).find((item) => item.id === atsResumeId);
    if (!resumeVersion) {
      toast({ title: "Choose a resume PDF first", variant: "destructive" });
      return;
    }

    if (!resumeVersion.parsed_text) {
      toast({
        title: "This resume is not ATS-ready yet",
        description: "The PDF uploaded successfully, but text extraction was limited. Try a text-based PDF instead.",
        variant: "destructive",
      });
      return;
    }

    const linkedJob = atsApplication.job_id ? jobsById[atsApplication.job_id] : null;
    const linkedJobTags = atsApplication.job_id ? tagsByJobId[atsApplication.job_id] ?? [] : [];
    const source: "linked_job" | "manual_description" =
      linkedJob && atsApplication.job_id ? "linked_job" : "manual_description";
    const result =
      linkedJob && atsApplication.job_id
        ? matchResumeToJob(jobRecordToAtsKeywordInput(linkedJob, linkedJobTags), {
            resumeText: resumeVersion.parsed_text,
            trackedSkills: userSkillsQuery.data ?? [],
          })
        : runAtsScan({
            resumeText: resumeVersion.parsed_text,
            targetKeywords: extractKeywordsFromJobText(manualJobDescription),
            trackedSkills: userSkillsQuery.data ?? [],
          });

    if (result.keywordCount === 0) {
      toast({
        title: "No job keywords found",
        description: atsApplication.job_id
          ? "This SweJobs role does not have enough tag data yet."
          : "Paste a job description before running the scan.",
        variant: "destructive",
      });
      return;
    }

    setAtsResult(result);
    void persistAtsMutation.mutateAsync({
      applicationId: atsApplication.id,
      result,
      source,
    });
  };

  const handleJobUrlPaste = async (event: ClipboardEvent<HTMLInputElement>) => {
    const pastedUrl = event.clipboardData.getData("text").trim();
    if (!pastedUrl) return;

    const canonical = canonicalizeJobUrl(pastedUrl);
    const normalizedUrl = canonical ?? pastedUrl;

    setForm((current) => ({ ...current, job_url: normalizedUrl }));
    setUrlMatchNotice(null);

    const exactLookupCandidates = buildUrlLookupCandidates(pastedUrl);

    const { data, error } = await supabase
      .from("jobs")
      .select("id, headline, employer_name, source_url")
      .in("source_url", exactLookupCandidates)
      .limit(5);

    const exactMatch = !error && data && data.length > 0 ? (data[0] as UrlMatchJob) : null;
    if (exactMatch) {
      setForm((current) => ({
        ...current,
        company: exactMatch.employer_name ?? current.company,
        job_title: exactMatch.headline,
        job_id: exactMatch.id,
      }));
      setUrlMatchNotice("Matched to SweJobs role.");
      return;
    }

    const hostPatterns = hostLookupIlikePatterns(pastedUrl);
    if (hostPatterns.length > 0) {
      const hostLookup = await supabase
        .from("jobs")
        .select("id, headline, employer_name, source_url")
        .or(`source_url.ilike.${hostPatterns[0]},source_url.ilike.${hostPatterns[1]}`)
        .order("published_at", { ascending: false })
        .limit(40);

      if (!hostLookup.error && hostLookup.data && hostLookup.data.length > 0) {
        const similarMatch = selectBestSimilarUrlMatch(
          pastedUrl,
          hostLookup.data as UrlMatchJob[],
        );
        if (similarMatch) {
          setForm((current) => ({
            ...current,
            company: similarMatch.employer_name ?? current.company,
            job_title: similarMatch.headline,
            job_id: similarMatch.id,
          }));
          setUrlMatchNotice("Matched to similar SweJobs role URL.");
          return;
        }
      }
    }

    const fallbackCompany = companyFromCareerPageDomain(pastedUrl);
    if (fallbackCompany) {
      setForm((current) => ({
        ...current,
        company: current.company.trim() ? current.company : fallbackCompany,
      }));
      setUrlMatchNotice(`Company matched from domain: ${fallbackCompany}.`);
    }

    const fetchedTitle = await fetchExternalJobTitle(pastedUrl);
    if (fetchedTitle) {
      setForm((current) => ({
        ...current,
        job_title: current.job_title.trim() ? current.job_title : fetchedTitle,
      }));
      setUrlMatchNotice((current) =>
        current ? `${current} Title fetched from job page.` : "Title fetched from job page.",
      );
    }
  };

  const isLoadingPage = loading || applicationsQuery.isLoading;
  const responseGoal = 10;
  const responseGap = Math.max(0, responseGoal - metrics.responseRate);
  const showResponseRate = responseRateReady((applicationsQuery.data ?? []) as unknown as Array<{ applied_at: string | null }>);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-page">Pipeline</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-muted p-1" role="group" aria-label="View">
              {([
                { id: "board", label: "Board", icon: LayoutGrid },
                { id: "list", label: "List", icon: ListIcon },
              ] as const).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={view === option.id}
                  onClick={() => changeView(option.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    view === option.id ? "bg-card text-foreground shadow-card" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <option.icon className="h-4 w-4" />
                  {option.label}
                </button>
              ))}
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="More pipeline actions" className="h-10 w-10">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem className="gap-2" onClick={exportApplications} disabled={!applicationsQuery.data?.length}>
                  <FileDown className="h-4 w-4 text-muted-foreground" /> Export CSV
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="gap-2"
                  onClick={() => importSavedAppliedMutation.mutate()}
                  disabled={importSavedAppliedMutation.isPending || !user}
                >
                  <ArrowRightLeft className="h-4 w-4 text-muted-foreground" /> Import applied saved jobs
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="outline" className="h-10 gap-2" onClick={openCreateDialog}>
              <Plus className="h-4 w-4" /> Add application
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 divide-border overflow-hidden rounded-xl border border-border bg-card shadow-card sm:grid-cols-4 sm:divide-x" aria-label="Quick stats">
          {[
            { label: "Applied this week", value: String(pipelineStats.appliedThisWeek) },
            { label: "Interviewing", value: String(pipelineStats.interviews) },
            { label: "Offers", value: String(metrics.offer) },
            {
              label: "Response rate",
              value: showResponseRate ? `${metrics.responseRate}%` : null,
              hint: showResponseRate ? (responseGap > 0 ? `Goal ${responseGoal}%` : "On target") : null,
            },
          ].map((stat) => (
            <div key={stat.label} className="px-5 py-4">
              <p className="text-xs text-muted-foreground">{stat.label}</p>
              {stat.value === null ? (
                <p className="mt-1 text-xs text-muted-foreground">Response rate appears after your first applications are 2 weeks old.</p>
              ) : (
                <p className="mt-1 flex items-baseline gap-2 text-2xl font-semibold tabular-nums tracking-tight">
                  {stat.value}
                  {"hint" in stat && stat.hint ? <span className="text-xs font-normal text-muted-foreground">{stat.hint}</span> : null}
                </p>
              )}
            </div>
          ))}
        </div>

        {view === "board" ? (
          <PipelineBoard
            applications={(applicationsQuery.data ?? []) as unknown as ApplicationRow[]}
            saved={trackedJobsQuery.data ?? []}
            busy={markSavedApplied.isPending || statusMutation.isPending}
            onMove={(application, status) =>
              statusMutation.mutate({ id: application.id, status, statusHistory: application.status_history })
            }
            onOpen={openEditDialog}
            onPeople={(application) =>
              setPeopleApplication({ id: application.id, company: application.company, job_title: application.job_title })
            }
            onMarkSavedApplied={(item) => markSavedApplied.mutate(item)}
          />
        ) : (
        <>
        <div role="tablist" aria-label="Pipeline stages" className="flex flex-wrap gap-1.5">
          {PIPELINE_STAGES.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={stage === tab.id}
              onClick={() => selectStage(tab.id)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                stage === tab.id
                  ? "border-primary/40 bg-brand-soft font-medium text-primary"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
              <span className="tabular-nums text-xs opacity-70">{stageCounts[tab.id]}</span>
            </button>
          ))}
        </div>

        {stage === "saved" ? (
          <SavedJobsPanel />
        ) : (
        <Card>
          <CardContent className="space-y-4 p-4">
            {momentum.awaitingResponse + momentum.followUpDue + momentum.activeThisWeek > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5" aria-label="Quick filters">
                {([
                  { id: "awaiting", label: "Awaiting response", value: momentum.awaitingResponse },
                  { id: "follow_up", label: "Follow-up due", value: momentum.followUpDue },
                  { id: "active_week", label: "Active this week", value: momentum.activeThisWeek },
                ] as const)
                  .filter((chip) => chip.value > 0)
                  .map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      aria-pressed={momentumFilter === chip.id}
                      onClick={() => {
                        setMomentumFilter((current) => (current === chip.id ? "all" : chip.id));
                        setStatusFilter("all");
                        setShowArchived(false);
                      }}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                        momentumFilter === chip.id
                          ? "border-primary/40 bg-brand-soft text-primary"
                          : "border-border text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {chip.label}
                      <span className="tabular-nums">{chip.value}</span>
                    </button>
                  ))}
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-[180px,minmax(0,1fr),220px,140px]">
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value as FilterStatus);
                  setMomentumFilter("all");
                }}
              >
                <SelectTrigger aria-label="Filter by status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {APPLICATION_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {STATUS_LABELS[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search company, title, notes…"
                aria-label="Search applications"
                className="order-first col-span-2 md:order-none md:col-span-1"
              />

              <Select value={sort} onValueChange={(value) => setSort(value as ApplicationSort)}>
                <SelectTrigger aria-label="Sort applications">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={pageSize} onValueChange={(value) => setPageSize(value as (typeof PAGE_SIZE_OPTIONS)[number])}>
                <SelectTrigger aria-label="Rows per page" className="hidden md:flex">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZE_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option} / page
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* On the Closed tab, rejected and withdrawn roles are what's showing, not hidden. */}
            {momentum.archived > 0 && stage !== "closed" && statusFilter !== "rejected" && statusFilter !== "withdrawn" ? (
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <span>Rejected and withdrawn roles are hidden.</span>
                <Button
                  type="button"
                  size="sm"
                  variant="link"
                  className="h-auto p-0 text-xs"
                  onClick={() => {
                    setShowArchived((current) => !current);
                    setStatusFilter("all");
                    setMomentumFilter("all");
                  }}
                >
                  {showArchived ? "Hide archived" : `Show archived (${momentum.archived})`}
                </Button>
              </div>
            ) : null}

            {selectedApplicationIds.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
                <p className="text-xs text-muted-foreground">
                  {selectedApplicationIds.length} selected
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={bulkStatusMutation.isPending}
                    onClick={() => bulkStatusMutation.mutate({ ids: selectedApplicationIds, status: "rejected" })}
                  >
                    Mark rejected
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={bulkDeleteMutation.isPending}
                    onClick={() => {
                      if (!window.confirm(`Delete ${selectedApplicationIds.length} selected applications?`)) return;
                      bulkDeleteMutation.mutate(selectedApplicationIds);
                    }}
                  >
                    Delete selected
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelectedApplicationIds([])}>
                    Clear
                  </Button>
                </div>
              </div>
            ) : null}

            {isLoadingPage ? (
              <div className="rounded-lg border border-border bg-muted/50 p-8 text-sm text-muted-foreground">
                Loading applications…
              </div>
            ) : applicationsQuery.isError ? (
              <div className="rounded-lg border border-danger/30 bg-danger-soft p-4 text-sm text-destructive">
                Could not load applications. {getErrorMessage(applicationsQuery.error)}
              </div>
            ) : filteredApplications.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-muted/50 p-10 text-center">
                <ClipboardList className="h-10 w-10 text-muted-foreground/40" />
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    {(applicationsQuery.data?.length ?? 0) > 0 ? "No applications match this view" : "No applications yet"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Mark roles applied or capture with the extension to track them here.
                  </p>
                </div>
                <Button className="gap-2" onClick={openCreateDialog}>
                  <Plus className="h-4 w-4" /> Add your first application
                </Button>
              </div>
            ) : (
              <>
                <div className="-mx-4 sm:-mx-5">
                  <div className="flex items-center gap-3 border-b border-border px-4 pb-2 text-xs text-muted-foreground sm:px-5">
                    <Checkbox
                      checked={allOnPageSelected}
                      onCheckedChange={(checked) => toggleSelectAllOnPage(Boolean(checked))}
                      aria-label="Select all applications on this page"
                      className="hidden sm:flex"
                    />
                    <span>
                      {filteredApplications.length} {filteredApplications.length === 1 ? "application" : "applications"}
                    </span>
                  </div>
                  <ul className="divide-y divide-border/70" aria-label="Applications">
                    {pageItems.map((application, index) => {
                      const nextAction = nextActionLabel(application as unknown as { status: string; applied_at: string | null; updated_at?: string | null });
                      const rowStage = stageForStatus(application.status);
                      const showStageHeader =
                        stage === "all" && (index === 0 || stageForStatus(pageItems[index - 1].status) !== rowStage);
                      return (
                        <Fragment key={application.id}>
                        {showStageHeader ? (
                          <li className="bg-muted/40 px-4 py-1.5 sm:px-5">
                            <h3 className="text-meta font-medium text-muted-foreground">
                              {PIPELINE_STAGES.find((item) => item.id === rowStage)?.label ?? rowStage}
                              <span className="ml-2 font-mono text-micro">{visibleStageCounts[rowStage]}</span>
                            </h3>
                          </li>
                        ) : null}
                        <li
                          className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 transition-colors hover:bg-accent/40 sm:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] sm:px-5"
                        >
                          <Checkbox
                            checked={selectedApplicationSet.has(application.id)}
                            onCheckedChange={(checked) => toggleSelection(application.id, Boolean(checked))}
                            aria-label={`Select application ${application.company} ${application.job_title}`}
                            className="hidden sm:flex"
                          />
                          <CompanyAvatar name={application.company} size="sm" />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => openEditDialog(application)}
                              className="block max-w-full truncate text-left text-sm font-medium hover:text-primary focus:outline-none focus-visible:underline"
                              title={application.job_title}
                            >
                              {application.job_title}
                            </button>
                            <p className="truncate text-xs text-muted-foreground">
                              {application.company}
                              <span aria-hidden> · </span>
                              <span title={formatDaysSinceApplied(application.applied_at) ?? undefined}>
                                {formatApplicationDate(application.applied_at)}
                              </span>
                              {nextAction ? (
                                <>
                                  <span aria-hidden> · </span>
                                  <span className={nextAction.due ? "text-warning" : undefined}>{nextAction.label}</span>
                                </>
                              ) : null}
                            </p>
                          </div>
                          <Select
                            value={application.status}
                            onValueChange={(value) =>
                              statusMutation.mutate({
                                id: application.id,
                                status: value as ApplicationStatus,
                                statusHistory: application.status_history,
                              })
                            }
                          >
                            <SelectTrigger
                              aria-label={`Status for ${application.job_title} at ${application.company}`}
                              className={cn(
                                "col-start-2 h-7 w-auto justify-self-start gap-1.5 rounded-full border-0 px-2.5 text-xs font-medium shadow-none sm:col-start-auto sm:justify-self-end",
                                STATUS_COLORS[application.status as ApplicationStatus],
                              )}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {APPLICATION_STATUSES.map((status) => (
                                <SelectItem key={status} value={status}>
                                  {STATUS_LABELS[status]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="col-start-3 row-start-1 h-8 w-8 text-muted-foreground sm:col-start-auto sm:row-start-auto"
                                aria-label={`Actions for ${application.job_title} at ${application.company}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                              <DropdownMenuItem className="gap-2" onClick={() => openEditDialog(application)}>
                                <Pencil className="h-4 w-4 text-muted-foreground" /> Edit details
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="gap-2"
                                onClick={() =>
                                  setPeopleApplication({ id: application.id, company: application.company, job_title: application.job_title })
                                }
                              >
                                <Users className="h-4 w-4 text-muted-foreground" /> People and outreach
                              </DropdownMenuItem>
                              {safeExternalHref(application.job_url) ? (
                                <DropdownMenuItem asChild className="gap-2">
                                  <a href={safeExternalHref(application.job_url) ?? undefined} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink className="h-4 w-4 text-muted-foreground" /> Open posting
                                  </a>
                                </DropdownMenuItem>
                              ) : null}
                              <DropdownMenuItem className="gap-2" onClick={() => openAtsDialog(application)}>
                                <FileSearch className="h-4 w-4 text-muted-foreground" /> Check resume match
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="gap-2 text-danger focus:text-danger"
                                onClick={() => {
                                  if (!window.confirm(`Delete ${application.job_title} at ${application.company}?`)) return;
                                  deleteMutation.mutate(application.id);
                                }}
                              >
                                <Trash2 className="h-4 w-4" /> Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </li>
                        </Fragment>
                      );
                    })}
                  </ul>
                </div>

                <div className="flex flex-col gap-3 border-t border-border pt-3 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
                  <p>
                    Showing {Math.min(filteredApplications.length, page * pageSizeValue + 1)}-
                    {Math.min(filteredApplications.length, (page + 1) * pageSizeValue)} of {filteredApplications.length}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((current) => current - 1)}>
                      Previous
                    </Button>
                    <span>
                      Page {page + 1} of {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages - 1}
                      onClick={() => setPage((current) => current + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
        )}
        </>
        )}

        {!loading && user ? (
          <p className="text-xs text-muted-foreground">
            Manage uploaded PDFs in{" "}
            <Link to="/resumes" className="text-primary underline">
              Resume Library
            </Link>
            .
          </p>
        ) : null}
      </div>

      <input
        ref={resumeUploadInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={handleResumeUpload}
      />

      <PeopleSheet application={peopleApplication} onOpenChange={(open) => !open && setPeopleApplication(null)} />
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
      <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingApplication ? "Edit application" : "New application"}</DialogTitle>
            <DialogDescription>
              Log where you applied. Paste a URL and we'll fill in what we can.
            </DialogDescription>
          </DialogHeader>

          <div className="grid max-h-[calc(90vh-11rem)] gap-4 overflow-y-auto pr-1">
            <div className="grid gap-2">
              <Label htmlFor="application-url">Job URL</Label>
              <Input
                id="application-url"
                value={form.job_url}
                autoFocus={!editingApplication}
                onChange={(event) => {
                  setUrlMatchNotice(null);
                  setForm((current) => ({ ...current, job_url: event.target.value, job_id: null }));
                }}
                onPaste={(event) => {
                  void handleJobUrlPaste(event);
                }}
                placeholder="Paste the job posting URL"
              />
              <p className="text-xs text-muted-foreground">
                We'll try to fill in the company and title for you.
              </p>
              {urlMatchNotice ? (
                <p className="text-xs text-success">{urlMatchNotice}</p>
              ) : null}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="application-company">Company</Label>
              <Input
                id="application-company"
                value={form.company}
                onChange={(event) =>
                  setForm((current) => ({ ...current, company: event.target.value, job_id: null }))
                }
                placeholder="Company name"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="application-title">Job title</Label>
              <Input
                id="application-title"
                value={form.job_title}
                onChange={(event) => setForm((current) => ({ ...current, job_title: event.target.value }))}
                placeholder="Software Engineer"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="application-status">Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(value) => setForm((current) => ({ ...current, status: value as ApplicationStatus }))}
                >
                  <SelectTrigger id="application-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {APPLICATION_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {STATUS_LABELS[status]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="application-date">Applied date</Label>
                <Input
                  id="application-date"
                  type="date"
                  value={form.applied_at}
                  onChange={(event) => setForm((current) => ({ ...current, applied_at: event.target.value }))}
                />
              </div>
            </div>

            {editingApplication ? (
              <div className="rounded-md border border-border bg-muted/50 px-3 py-2">
                <p className="text-xs font-medium text-muted-foreground">Status timeline</p>
                <div className="mt-2 space-y-1">
                  {editingStatusTimeline.length > 0 ? (
                    editingStatusTimeline.map((entry) => (
                      <p key={`${entry.status}-${entry.at}`} className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{STATUS_LABELS[entry.status]}</span>
                        {" · "}
                        {formatStatusHistoryTimestamp(entry.at)}
                      </p>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground">No status timeline yet.</p>
                  )}
                </div>
              </div>
            ) : null}

            {!form.job_id ? (
              <div className="grid gap-2">
                <Label htmlFor="application-ats-target">Job description (optional for ATS preflight)</Label>
                <Textarea
                  id="application-ats-target"
                  value={form.ats_job_description}
                  onChange={(event) => setForm((current) => ({ ...current, ats_job_description: event.target.value }))}
                  placeholder="Paste key requirements if this role is not in SweJobs yet."
                  rows={4}
                />
              </div>
            ) : null}

            <div className="grid gap-3">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="application-resume-choice">Resume used</Label>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  disabled={uploadResumeMutation.isPending || resumeLimitReached}
                  onClick={() => resumeUploadInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" /> Upload PDF
                </Button>
              </div>

              <Select
                value={form.resume_version_id}
                onValueChange={(value) => setForm((current) => ({ ...current, resume_version_id: value }))}
              >
                <SelectTrigger id="application-resume-choice">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={RESUME_NONE}>No resume selected</SelectItem>
                  {availableResumes.map((resumeVersion) => (
                    <SelectItem key={resumeVersion.id} value={resumeVersion.id}>
                      {resumeVersion.label}
                      {resumeVersion.is_default ? " (Default)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <p className="text-xs text-muted-foreground">
                Or upload a new PDF right here. You can also manage resumes in{" "}
                <Link to="/resumes" className="text-primary underline">
                  Resume Library
                </Link>
                .
              </p>

              {resumeLimitReached ? (
                <p className="text-xs text-warning">
                  Resume limit reached ({MAX_RESUMES_PER_USER}). Delete an older resume to upload a new one.
                </p>
              ) : null}

              {editingApplication?.resume_label && !editingApplication.resume_version_id ? (
                <p className="text-xs text-muted-foreground">
                  This row still has a legacy label saved: <span className="font-medium text-foreground">{editingApplication.resume_label}</span>.
                  Select a PDF resume to replace it.
                </p>
              ) : null}

              {preflightAts ? (
                <div className="rounded-md border border-border bg-muted/50 px-3 py-2 text-xs">
                  <p className="font-medium text-foreground">ATS preflight: {preflightAts.result.score}% match</p>
                  <p className="mt-1 text-muted-foreground">
                    Matched {preflightAts.result.matchedKeywords.length}, missing {preflightAts.result.missingKeywords.length}.
                  </p>
                  {preflightAts.result.missingKeywords.length > 0 ? (
                    <p className="mt-1 line-clamp-2 text-muted-foreground">
                      Missing: {preflightAts.result.missingKeywords.slice(0, 6).join(", ")}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="application-notes">Notes</Label>
              <Textarea
                id="application-notes"
                value={form.notes}
                onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                placeholder="Outcome, recruiter name, next steps, anything you want to remember."
                rows={4}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={() => void handleGenerateCoverLetter()}>
                Generate cover letter
              </Button>
              <p className="self-center text-xs text-muted-foreground">
                Uses your Profile details. Edit them under Profile if the draft looks thin.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={upsertMutation.isPending}>
              {editingApplication ? "Save changes" : "Create application"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={coverLetterDialogOpen} onOpenChange={setCoverLetterDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Cover letter draft</DialogTitle>
            <DialogDescription>
              Template-based draft from your profile. Review and edit before pasting into an application form.
            </DialogDescription>
          </DialogHeader>
          <Textarea value={coverLetterText} readOnly rows={14} className="font-mono text-sm" />
          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setCoverLetterDialogOpen(false)}>
              Close
            </Button>
            {safeExternalHref(coverLetterApplyUrl) ? (
              <Button variant="secondary" asChild>
                <a href={safeExternalHref(coverLetterApplyUrl) ?? undefined} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Open apply page
                </a>
              </Button>
            ) : null}
            <Button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(coverLetterText);
                  toast({ title: "Copied to clipboard" });
                } catch (error) {
                  toast({
                    title: "Could not copy",
                    description: getErrorMessage(error),
                    variant: "destructive",
                  });
                }
              }}
            >
              <Copy className="mr-2 h-4 w-4" />
              Copy to clipboard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={atsDialogOpen} onOpenChange={setAtsDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>ATS Scan</DialogTitle>
            <DialogDescription>
              Run a quick keyword match between one uploaded resume and this application target.
            </DialogDescription>
          </DialogHeader>

          {atsApplication ? (
            <div className="grid max-h-[calc(90vh-11rem)] gap-4 overflow-y-auto pr-1">
              <div className="rounded-lg border border-border bg-muted/50 px-4 py-3">
                <p className="font-medium">
                  {atsApplication.company} · {atsApplication.job_title}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {atsApplication.job_id
                    ? "Using SweJobs tags and job content already in the database."
                    : "Paste the job description below so the scan has target keywords."}
                </p>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="ats-resume">Resume PDF</Label>
                <Select value={atsResumeId} onValueChange={setAtsResumeId}>
                  <SelectTrigger id="ats-resume">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={RESUME_NONE}>Choose a resume</SelectItem>
                    {availableResumes.map((resumeVersion) => (
                      <SelectItem key={resumeVersion.id} value={resumeVersion.id}>
                        {resumeVersion.label}
                        {resumeVersion.is_default ? " (Default)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {!atsApplication.job_id ? (
                <div className="grid gap-2">
                  <Label htmlFor="ats-job-description">Job description</Label>
                  <Textarea
                    id="ats-job-description"
                    rows={8}
                    value={manualJobDescription}
                    onChange={(event) => setManualJobDescription(event.target.value)}
                    placeholder="Paste the job description here for manual applications."
                  />
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  This is a deterministic keyword scan. It does not rewrite your resume or use AI feedback.
                </p>
                <Button className="gap-2" onClick={runCurrentAtsScan}>
                  <FileSearch className="h-4 w-4" /> Run scan
                </Button>
              </div>

              {atsResult ? (
                <div className="space-y-4 rounded-lg border border-border bg-muted/50 p-4">
                  <div className="grid gap-3 md:grid-cols-3">
                    <Card className="border-border bg-card">
                      <CardContent className="p-4">
                        <p className="text-xs text-muted-foreground">Keyword match</p>
                        <p className="mt-2 text-2xl font-semibold">{atsResult.score}%</p>
                      </CardContent>
                    </Card>
                    <Card className="border-border bg-card">
                      <CardContent className="p-4">
                        <p className="text-xs text-muted-foreground">Matched</p>
                        <p className="mt-2 text-2xl font-semibold">{atsResult.matchedKeywords.length}</p>
                      </CardContent>
                    </Card>
                    <Card className="border-border bg-card">
                      <CardContent className="p-4">
                        <p className="text-xs text-muted-foreground">Missing</p>
                        <p className="mt-2 text-2xl font-semibold">{atsResult.missingKeywords.length}</p>
                      </CardContent>
                    </Card>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Matched keywords</p>
                      <div className="flex flex-wrap gap-2">
                        {atsResult.matchedKeywords.length > 0 ? (
                          atsResult.matchedKeywords.map((keyword) => (
                            <Badge key={keyword} variant="secondary">
                              {keyword}
                            </Badge>
                          ))
                        ) : (
                          <p className="text-sm text-muted-foreground">No matched keywords yet.</p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm font-medium">Missing keywords</p>
                      <div className="flex flex-wrap gap-2">
                        {atsResult.missingKeywords.length > 0 ? (
                          atsResult.missingKeywords.map((keyword) => (
                            <Badge key={keyword} variant="outline">
                              {keyword}
                            </Badge>
                          ))
                        ) : (
                          <p className="text-sm text-muted-foreground">No major gaps from the target keywords.</p>
                        )}
                      </div>
                    </div>

                    {atsResult.recommendations.length > 0 ? (
                      <div className="space-y-2">
                        <p className="text-sm font-medium">Recommendations</p>
                        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                          {atsResult.recommendations.map((recommendation) => (
                            <li key={recommendation}>{recommendation}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={() => setAtsDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
