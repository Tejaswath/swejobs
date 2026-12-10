import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  FileText,
  Pencil,
  Plus,
  Star,
  Trash2,
  Upload,
} from "lucide-react";

import { AppLayout } from "@/components/AppLayout";
import { CvList, type CvListItem } from "@/components/profile/CvList";
import { PersonalDetailsForm } from "@/components/profile/PersonalDetailsForm";
import { SearchDeadlineForm } from "@/components/profile/SearchDeadlineForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { getErrorMessage, toDisplayError } from "@/lib/errors";
import {
  deleteResumeVersion,
  deriveResumeLabel,
  formatResumeFileSize,
  MAX_RESUMES_PER_USER,
  openResumeDownload,
  uploadResumeVersion,
  type ResumeVersionRow,
} from "@/lib/resumes";

const RESUME_ARCHIVE_UNUSED_DAYS = 60;

type ResumeVersionFormState = {
  label: string;
  is_default: boolean;
};

type ResumeUsageRow = {
  resume_version_id: string | null;
  applied_at: string | null;
  updated_at: string | null;
};

function emptyResumeVersionForm(): ResumeVersionFormState {
  return {
    label: "",
    is_default: false,
  };
}

function toResumeVersionForm(version: ResumeVersionRow): ResumeVersionFormState {
  return {
    label: version.label,
    is_default: version.is_default,
  };
}

export default function Profile() {
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const [resumeDialogOpen, setResumeDialogOpen] = useState(false);
  const [confirmStaleOpen, setConfirmStaleOpen] = useState(false);
  const [editingResumeVersion, setEditingResumeVersion] = useState<ResumeVersionRow | null>(null);
  const [resumeVersionForm, setResumeVersionForm] = useState<ResumeVersionFormState>(emptyResumeVersionForm());

  const invalidateResumeCaches = () => {
    if (!user) return Promise.resolve();
    return Promise.all([
      qc.invalidateQueries({ queryKey: ["resume-versions", user.id] }),
      qc.invalidateQueries({ queryKey: ["default-resume-for-ats", user.id] }),
    ]).then(() => undefined);
  };

  useEffect(() => {
    document.title = "Profile | SweJobs";
  }, []);

  const resumeVersionsQuery = useQuery({
    queryKey: ["resume-versions", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("resume_versions")
        .select(
          "id, user_id, label, target_role, notes, is_default, storage_path, file_name, file_size_bytes, mime_type, " +
            "parsed_text, text_extracted_at, created_at, updated_at",
        )
        .eq("user_id", user!.id)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: true });
      if (error) throw toDisplayError(error, "Could not load your resume library.");
      return data ?? [];
    },
  });

  const resumeUsageQuery = useQuery({
    queryKey: ["resume-usage", user?.id],
    enabled: !!user && (resumeVersionsQuery.data?.length ?? 0) > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("applications")
        .select("resume_version_id, applied_at, updated_at")
        .eq("user_id", user!.id)
        .not("resume_version_id", "is", null);
      if (error) throw toDisplayError(error, "Could not load resume usage history.");
      return (data ?? []) as ResumeUsageRow[];
    },
  });

  const uploadResumeMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!user) throw new Error("Sign in required");
      return uploadResumeVersion({
        supabase,
        userId: user.id,
        file,
        label: deriveResumeLabel(file.name),
        isDefault: (resumeVersionsQuery.data?.length ?? 0) === 0,
      });
    },
    onSuccess: (resumeVersion) => {
      void invalidateResumeCaches();
      toast({
        title: "CV uploaded",
        description: resumeVersion.text_extracted_at
          ? "PDF stored and ready for ATS scans."
          : "PDF stored. Text extraction was limited, so ATS scans may be weaker for this file.",
      });
    },
    onError: (error: unknown) => {
      toast({ title: "Could not upload resume", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const updateResumeVersionMutation = useMutation({
    mutationFn: async () => {
      if (!user || !editingResumeVersion) throw new Error("CV not selected");

      if (resumeVersionForm.is_default) {
        const { error: clearError } = await supabase
          .from("resume_versions")
          .update({ is_default: false })
          .eq("user_id", user.id)
          .eq("is_default", true);
        if (clearError) throw toDisplayError(clearError, "Could not update the default resume.");
      }

      const { error } = await supabase
        .from("resume_versions")
        .update({
          label: resumeVersionForm.label.trim(),
          is_default: resumeVersionForm.is_default,
        })
        .eq("id", editingResumeVersion.id);

      if (error) throw toDisplayError(error, "Could not update this resume.");
    },
    onSuccess: () => {
      void invalidateResumeCaches();
      toast({ title: "CV renamed" });
      setResumeDialogOpen(false);
      setEditingResumeVersion(null);
      setResumeVersionForm(emptyResumeVersionForm());
    },
    onError: (error: unknown) => {
      toast({ title: "Could not update resume", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: async (resumeVersion: ResumeVersionRow) => {
      if (!user) throw new Error("Sign in required");

      const { error: clearError } = await supabase
        .from("resume_versions")
        .update({ is_default: false })
        .eq("user_id", user.id)
        .eq("is_default", true);
      if (clearError) throw toDisplayError(clearError, "Could not update the default resume.");

      const { error } = await supabase
        .from("resume_versions")
        .update({ is_default: true })
        .eq("id", resumeVersion.id);
      if (error) throw toDisplayError(error, "Could not set the default resume.");
    },
    onSuccess: () => {
      void invalidateResumeCaches();
      toast({ title: "Default resume updated" });
    },
    onError: (error: unknown) => {
      toast({ title: "Could not set default resume", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const deleteResumeMutation = useMutation({
    mutationFn: async (resumeVersion: ResumeVersionRow) => deleteResumeVersion(supabase, resumeVersion),
    onSuccess: () => {
      void invalidateResumeCaches();
      toast({ title: "CV deleted" });
    },
    onError: (error: unknown) => {
      toast({ title: "Couldn't delete the CV", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const deleteArchiveCandidatesMutation = useMutation({
    mutationFn: async (candidates: ResumeVersionRow[]) => {
      for (const resumeVersion of candidates) {
        await deleteResumeVersion(supabase, resumeVersion);
      }
    },
    onSuccess: (_data, candidates) => {
      void invalidateResumeCaches();
      toast({
        title: "Archive cleanup complete",
        description: `Deleted ${candidates.length} unused CV${candidates.length === 1 ? "" : "s"}.`,
      });
    },
    onError: (error: unknown) => {
      toast({ title: "Could not clean archive candidates", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const downloadResumeMutation = useMutation({
    mutationFn: async (resumeVersion: ResumeVersionRow) => openResumeDownload(supabase, resumeVersion),
    onError: (error: unknown) => {
      toast({ title: "Could not open resume", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const resumeVersions = resumeVersionsQuery.data ?? [];
  const defaultResume = resumeVersions.find((version) => version.is_default) ?? resumeVersions[0] ?? null;
  const resumeLimitReached = resumeVersions.length >= MAX_RESUMES_PER_USER;
  const lastUsedByResumeId = useMemo(() => {
    const map = new Map<string, string>();
    for (const usage of resumeUsageQuery.data ?? []) {
      if (!usage.resume_version_id) continue;
      const candidate = usage.applied_at ?? usage.updated_at;
      if (!candidate) continue;
      const previous = map.get(usage.resume_version_id);
      if (!previous || new Date(candidate).getTime() > new Date(previous).getTime()) {
        map.set(usage.resume_version_id, candidate);
      }
    }
    return map;
  }, [resumeUsageQuery.data]);

  const archiveCandidates = useMemo(() => {
    const nowMs = Date.now();
    return resumeVersions.filter((resumeVersion) => {
      if (!resumeVersion.storage_path) return false;
      if (resumeVersion.is_default) return false;
      const referenceIso = lastUsedByResumeId.get(resumeVersion.id) ?? resumeVersion.created_at;
      if (!referenceIso) return false;
      const referenceMs = new Date(referenceIso).getTime();
      if (Number.isNaN(referenceMs)) return false;
      const ageDays = Math.floor((nowMs - referenceMs) / 86_400_000);
      return ageDays >= RESUME_ARCHIVE_UNUSED_DAYS;
    });
  }, [lastUsedByResumeId, resumeVersions]);

  const archiveCandidateSet = useMemo(() => new Set(archiveCandidates.map((resumeVersion) => resumeVersion.id)), [archiveCandidates]);

  if (!loading && !user) return <Navigate to="/auth" replace />;

  const openEditResumeDialog = (resumeVersion: ResumeVersionRow) => {
    setEditingResumeVersion(resumeVersion);
    setResumeVersionForm(toResumeVersionForm(resumeVersion));
    setResumeDialogOpen(true);
  };

  const handleUploadInput = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (resumeLimitReached) {
      toast({
        title: "CV limit reached",
        description: `You can keep up to ${MAX_RESUMES_PER_USER} CVs. Delete one to upload another.`,
        variant: "destructive",
      });
      return;
    }
    await uploadResumeMutation.mutateAsync(file);
  };

  const cvItems: CvListItem[] = resumeVersions.map((resumeVersion) => {
    const lastUsedAt = lastUsedByResumeId.get(resumeVersion.id);
    const referenceIso = lastUsedAt ?? resumeVersion.created_at;
    const ageDays = referenceIso ? Math.max(0, Math.floor((Date.now() - new Date(referenceIso).getTime()) / 86_400_000)) : 0;
    return {
      id: resumeVersion.id,
      label: resumeVersion.label,
      fileName: resumeVersion.file_name,
      sizeLabel: formatResumeFileSize(resumeVersion.file_size_bytes),
      usedLabel: lastUsedAt ? `Used ${ageDays === 0 ? "today" : `${ageDays}d ago`}` : "Not used yet",
      isDefault: !!resumeVersion.is_default,
      hasFile: !!resumeVersion.storage_path,
      stale: archiveCandidateSet.has(resumeVersion.id),
    };
  });
  const byId = (id: string) => resumeVersions.find((version) => version.id === id);

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl">
        <div className="pb-2">
          <h1 className="font-serif text-page">Profile</h1>
          <p className="mt-1 text-meta text-muted-foreground">Fills applications and cover letters. Private to you.</p>
        </div>

        <div className="divide-y divide-border">
          <section className="grid gap-4 py-8 md:grid-cols-[200px_1fr] md:gap-6" aria-labelledby="cv-heading">
            <div>
              <h2 id="cv-heading" className="text-heading">CV</h2>
              <p className="mt-1 text-meta text-muted-foreground">PDF, max 3 MB. You can keep up to {MAX_RESUMES_PER_USER} CVs. Private to you.</p>
            </div>
            <div className="min-w-0 space-y-3">
              <input
                ref={uploadInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={handleUploadInput}
              />
              {resumeVersionsQuery.isLoading ? (
                <p className="rounded-lg border border-border px-4 py-8 text-sm text-muted-foreground">Loading your CVs…</p>
              ) : resumeVersionsQuery.isError ? (
                <p className="rounded-lg border border-danger/30 px-4 py-4 text-sm text-danger">
                  Couldn't load your CVs. {getErrorMessage(resumeVersionsQuery.error)}
                </p>
              ) : (
                <CvList
                  items={cvItems}
                  busy={uploadResumeMutation.isPending || deleteResumeMutation.isPending}
                  onUpload={() => uploadInputRef.current?.click()}
                  onOpen={(id) => {
                    const version = byId(id);
                    if (version) downloadResumeMutation.mutate(version);
                  }}
                  onSetDefault={(id) => {
                    const version = byId(id);
                    if (version) setDefaultMutation.mutate(version);
                  }}
                  onRename={(id) => {
                    const version = byId(id);
                    if (version) openEditResumeDialog(version);
                  }}
                  onDelete={(id) => {
                    const version = byId(id);
                    if (version) deleteResumeMutation.mutate(version);
                  }}
                />
              )}
              {resumeVersions.length > 0 ? (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => uploadInputRef.current?.click()}
                    disabled={uploadResumeMutation.isPending || resumeLimitReached}
                  >
                    <Upload /> {uploadResumeMutation.isPending ? "Uploading…" : "Upload PDF"}
                  </Button>
                  {resumeLimitReached ? (
                    <span className="text-meta text-muted-foreground">Limit reached. Delete one to upload another.</span>
                  ) : null}
                  {archiveCandidates.length > 0 ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground"
                      disabled={deleteArchiveCandidatesMutation.isPending}
                      onClick={() => setConfirmStaleOpen(true)}
                    >
                      {deleteArchiveCandidatesMutation.isPending
                        ? "Deleting…"
                        : `Delete ${archiveCandidates.length} unused for ${RESUME_ARCHIVE_UNUSED_DAYS}+ days`}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>

          {user ? <PersonalDetailsForm userId={user.id} defaultResume={defaultResume} /> : null}
          {user ? <SearchDeadlineForm /> : null}
        </div>
      </div>

      <Dialog open={confirmStaleOpen} onOpenChange={setConfirmStaleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Delete {archiveCandidates.length} unused CV{archiveCandidates.length === 1 ? "" : "s"}?
            </DialogTitle>
            <DialogDescription>
              These haven't been used for {RESUME_ARCHIVE_UNUSED_DAYS}+ days. The PDFs are removed and can't be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmStaleOpen(false)}>
              Keep them
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                deleteArchiveCandidatesMutation.mutate(archiveCandidates);
                setConfirmStaleOpen(false);
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={resumeDialogOpen} onOpenChange={setResumeDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename CV</DialogTitle>
            <DialogDescription>
              A short name you'll recognise, like Backend or General.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="resume-label">Label</Label>
              <Input
                id="resume-label"
                value={resumeVersionForm.label}
                onChange={(event) => setResumeVersionForm((current) => ({ ...current, label: event.target.value }))}
                placeholder="Backend, General, Finance"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={resumeVersionForm.is_default}
                onChange={(event) =>
                  setResumeVersionForm((current) => ({ ...current, is_default: event.target.checked }))
                }
              />
              Use this CV for new applications by default
            </label>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setResumeDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => updateResumeVersionMutation.mutate()}
              disabled={!resumeVersionForm.label.trim() || updateResumeVersionMutation.isPending}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
