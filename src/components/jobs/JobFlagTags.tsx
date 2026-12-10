import { flagTags } from "@/components/jobs/PickBadges";
import { TagLine, type Tag } from "@/components/jobs/TagLine";
import { jobFlags, roleKindLabel } from "@/lib/jobFlags";

/** On a role's page: what kind of role it is, and what to check before applying, in words. */
export function JobFlagTags({ reasonCodes }: { reasonCodes: readonly string[] | null | undefined }) {
  const flags = jobFlags(reasonCodes);
  const kind = roleKindLabel(reasonCodes);
  if (!flags.length && !kind) return null;
  const tags: Tag[] = [...(kind ? [{ key: "kind", label: kind }] : []), ...flagTags(reasonCodes)];
  return (
    <div className="space-y-1">
      <TagLine tags={tags} />
      {flags.map((flag) => (
        <p key={flag.code} className="text-meta text-muted-foreground">
          {flag.title}
        </p>
      ))}
    </div>
  );
}
