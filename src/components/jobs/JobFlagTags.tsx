import { Badge } from "@/components/ui/badge";
import { jobFlags, roleKindLabel } from "@/lib/jobFlags";

/** On a role's page: what kind of role it is, and what to check before applying, in words. */
export function JobFlagTags({ reasonCodes }: { reasonCodes: readonly string[] | null | undefined }) {
  const flags = jobFlags(reasonCodes);
  const kind = roleKindLabel(reasonCodes);
  if (!flags.length && !kind) return null;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {kind ? <Badge variant="neutral">{kind}</Badge> : null}
        {flags.map((flag) => (
          <Badge key={flag.code} variant="check">
            {flag.label}
          </Badge>
        ))}
      </div>
      {flags.map((flag) => (
        <p key={flag.code} className="text-meta text-muted-foreground">
          {flag.title}
        </p>
      ))}
    </div>
  );
}
