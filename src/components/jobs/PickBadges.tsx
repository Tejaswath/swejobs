import { Award, GraduationCap, Heart, Plane, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { PickReasonKey, TopPick } from "@/lib/topPick";

const ICON: Record<PickReasonKey, typeof Plane> = {
  sponsor: Plane,
  grad: GraduationCap,
  target: Sparkles,
  top_company: Award,
  taste: Heart,
};

/** The reasons a role is a top pick, sponsorship first. */
export function PickBadges({ pick, max = 2 }: { pick: TopPick | null; max?: number }) {
  if (!pick) return null;
  return (
    <>
      {pick.reasons.slice(0, max).map((reason) => {
        const Icon = ICON[reason.key];
        return (
          <Badge key={reason.key} variant={reason.key === "sponsor" ? "sponsor" : "pick"}>
            <Icon className="h-3 w-3" aria-hidden />
            {reason.label}
          </Badge>
        );
      })}
    </>
  );
}
