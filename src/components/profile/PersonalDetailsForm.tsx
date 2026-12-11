import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { getErrorMessage } from "@/lib/errors";
import {
  getUserProfile,
  normalizeUserProfileInput,
  suggestProfileFieldsFromResumeText,
  upsertUserProfile,
  type UserProfileInput,
  type UserProfileRow,
} from "@/lib/profile";
import type { ResumeVersionRow } from "@/lib/resumes";

type PersonalDetailsFormProps = {
  userId: string;
  defaultResume?: ResumeVersionRow | null;
};

function toFormState(profile: UserProfileRow | null | undefined): UserProfileInput {
  return {
    first_name: profile?.first_name ?? "",
    last_name: profile?.last_name ?? "",
    email: profile?.email ?? "",
    phone: profile?.phone ?? "",
    headline: profile?.headline ?? "",
    location: profile?.location ?? "",
    linkedin_url: profile?.linkedin_url ?? "",
    portfolio_url: profile?.portfolio_url ?? "",
    github_url: profile?.github_url ?? "",
    about_me: profile?.about_me ?? "",
  };
}

export function PersonalDetailsForm({ userId, defaultResume }: PersonalDetailsFormProps) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState<UserProfileInput>(toFormState(null));
  const [emailError, setEmailError] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ["user-profile", userId],
    queryFn: () => getUserProfile(supabase, userId),
  });

  useEffect(() => {
    if (profileQuery.data) {
      setForm(toFormState(profileQuery.data));
    }
  }, [profileQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async () => upsertUserProfile(supabase, userId, form),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["user-profile", userId] });
      toast({ title: "Profile saved", description: "Your apply-assist details are updated." });
    },
    onError: (error: unknown) => {
      toast({ title: "Could not save profile", description: getErrorMessage(error), variant: "destructive" });
    },
  });

  const applyResumeSuggestions = () => {
    const suggestions = suggestProfileFieldsFromResumeText(defaultResume?.parsed_text);
    if (Object.keys(suggestions).length === 0) {
      toast({
        title: "No suggestions found",
        description: "Upload a CV with selectable text first.",
        variant: "destructive",
      });
      return;
    }

    setForm((current) => ({ ...current, ...suggestions }));
    toast({ title: "Suggestions applied", description: "Review and save when ready." });
  };

  const normalized = normalizeUserProfileInput(form);
  const saved = toFormState(profileQuery.data);
  const dirty = (Object.keys(saved) as (keyof UserProfileInput)[]).some((key) => (form[key] ?? "") !== (saved[key] ?? ""));

  const field = (key: keyof UserProfileInput, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`profile-${key}`} className="text-[13px] font-medium">
        {label}
      </Label>
      <Input
        id={`profile-${key}`}
        value={(form[key] as string | null | undefined) ?? ""}
        onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
        {...props}
      />
    </div>
  );

  return (
    <>
      <SettingsSection
        title="You"
        description="How you appear on applications."
        action={
          defaultResume ? (
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={applyResumeSuggestions}>
              <FileText className="h-3.5 w-3.5" aria-hidden /> Fill from CV
            </Button>
          ) : null
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {field("first_name", "First name", { autoComplete: "given-name" })}
          {field("last_name", "Last name", { autoComplete: "family-name" })}
          {field("headline", "Headline", { placeholder: "Junior software engineer" })}
          {field("location", "Location", { placeholder: "Stockholm, Sweden", autoComplete: "address-level2" })}
        </div>
      </SettingsSection>

      <SettingsSection title="Contact" description="Used when a form asks for it.">
        <div className="grid gap-4 sm:grid-cols-2">
          {field("email", "Email", { type: "email", autoComplete: "email" })}
          {field("phone", "Phone", { type: "tel", autoComplete: "tel" })}
        </div>
        {emailError ? (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {emailError}
          </p>
        ) : null}
      </SettingsSection>

      <SettingsSection title="Links" description="Recruiters check these.">
        <div className="grid gap-4">
          {field("linkedin_url", "LinkedIn", { type: "url", placeholder: "https://linkedin.com/in/…" })}
          {field("github_url", "GitHub", { type: "url", placeholder: "https://github.com/…" })}
          {field("portfolio_url", "Portfolio", { type: "url", placeholder: "https://…" })}
        </div>
      </SettingsSection>

      <SettingsSection title="About" description="Two or three sentences. Used in cover letters and intro emails.">
        <Textarea
          id="profile-about"
          aria-label="About you"
          rows={4}
          value={form.about_me ?? ""}
          onChange={(event) => setForm((current) => ({ ...current, about_me: event.target.value }))}
          placeholder="Your background and what you're looking for."
        />
      </SettingsSection>

      <div className="sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-3 border-t border-border bg-background/90 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
        <p className="text-meta text-muted-foreground" aria-live="polite">
          {saveMutation.isPending ? "Saving…" : dirty ? "Unsaved changes" : profileQuery.data ? "All changes saved" : "Not saved yet"}
        </p>
        <Button
          type="button"
          onClick={() => {
            const email = (form.email ?? "").trim();
            if (email && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) {
              setEmailError("That email address doesn't look right.");
              return;
            }
            setEmailError(null);
            saveMutation.mutate();
          }}
          disabled={saveMutation.isPending || !dirty}
        >
          Save profile
        </Button>
      </div>
    </>
  );
}

function SettingsSection({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4 py-8 md:grid-cols-[200px_1fr] md:gap-6" aria-label={title}>
      <div>
        <h2 className="text-heading">{title}</h2>
        <p className="mt-1 text-meta text-muted-foreground">{description}</p>
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
