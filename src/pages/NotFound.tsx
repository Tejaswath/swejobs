import { ArrowLeft, Compass } from "lucide-react";
import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";

import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    document.title = "Page not found | SweJobs";
  }, []);

  return (
    <AppLayout>
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-primary">
          <Compass className="h-7 w-7" />
        </span>
        <p className="text-sm font-medium text-primary">404</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">This page doesn&apos;t exist</h1>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
          <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{location.pathname}</code> may have moved, or the link
          is out of date.
        </p>
        <div className="mt-6 flex gap-2">
          <Button asChild variant="outline" className="gap-1.5">
            <Link to="/">
              <ArrowLeft className="h-4 w-4" /> Home
            </Link>
          </Button>
          <Button asChild>
            <Link to="/jobs">Explore roles</Link>
          </Button>
        </div>
      </div>
    </AppLayout>
  );
};

export default NotFound;
