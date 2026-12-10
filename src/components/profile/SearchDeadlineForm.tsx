import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSearchDeadline } from "@/hooks/useSearchDeadline";
import { useToast } from "@/hooks/use-toast";

/** "67 days to 15 Feb" on Today comes from here. */
export function SearchDeadlineForm() {
  const { deadline, save } = useSearchDeadline();
  const { toast } = useToast();
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? deadline ?? "";
  const changed = draft !== null && draft !== (deadline ?? "");

  const submit = (next: string | null) =>
    save.mutate(next, {
      onSuccess: () => {
        setDraft(null);
        toast({ title: next ? "Deadline saved" : "Deadline cleared" });
      },
      onError: (error: Error) => toast({ title: "Couldn't save the deadline", description: error.message, variant: "destructive" }),
    });

  return (
    <section className="grid gap-4 py-8 md:grid-cols-[200px_1fr] md:gap-6">
      <div>
        <h2 className="text-heading">
          Search deadline
        </h2>
        <p className="mt-1 text-meta text-muted-foreground">Today counts down to it. For example, when your job-seeker permit ends.</p>
      </div>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (changed) submit(draft || null);
        }}
      >
        <Input
          type="date"
          aria-label="Search deadline"
          value={value}
          onChange={(event) => setDraft(event.target.value)}
          className="w-44 font-mono text-sm"
        />
        <Button type="submit" variant="outline" size="sm" aria-label="Save deadline" disabled={!changed || save.isPending}>
          Save
        </Button>
        {deadline ? (
          <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" disabled={save.isPending} onClick={() => submit(null)}>
            Clear
          </Button>
        ) : null}
      </form>
    </section>
  );
}
