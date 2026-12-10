import { useEffect, useState } from "react";

import { AppLayout } from "@/components/AppLayout";
import { Landing } from "@/components/landing/Landing";
import { useAuth } from "@/hooks/useAuth";
import Today from "@/pages/Today";

const LAST_VISIT_KEY = "swejobs.overview.last-visit.v1";

/** Home: Today for signed-in users, the product landing page for visitors. */
export default function Index() {
  const { user, loading } = useAuth();
  const [previousVisitIso, setPreviousVisitIso] = useState<string | null>(null);

  useEffect(() => {
    document.title = user ? "Today | SweJobs" : "SweJobs: software jobs in Sweden you can actually apply to";
  }, [user]);

  useEffect(() => {
    try {
      setPreviousVisitIso(localStorage.getItem(LAST_VISIT_KEY));
      localStorage.setItem(LAST_VISIT_KEY, new Date().toISOString());
    } catch {
      // Storage blocked: Today falls back to the last 3 days.
    }
  }, []);

  if (loading) {
    return (
      <AppLayout>
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      </AppLayout>
    );
  }

  return <AppLayout>{user ? <Today previousVisitIso={previousVisitIso} /> : <Landing />}</AppLayout>;
}
