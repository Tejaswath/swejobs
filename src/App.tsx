import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Routes, Route } from "react-router";

import { ExploreRedirect } from "@/components/shell/ExploreRedirect";
import { AuthProvider } from "@/hooks/useAuth";
import { ThemeProvider } from "@/hooks/useTheme";
import { lazy, Suspense, useEffect } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { QUERY_CLIENT_DEFAULTS } from "@/lib/jobQueries";

const queryClient = new QueryClient({ defaultOptions: QUERY_CLIENT_DEFAULTS });
const Index = lazy(() => import("./pages/Index"));
const Auth = lazy(() => import("./pages/Auth"));
const OpenDoors = lazy(() => import("./pages/OpenDoors"));
const Jobs = lazy(() => import("./pages/Jobs"));
const JobDetail = lazy(() => import("./pages/JobDetail"));
const TrackedJobs = lazy(() => import("./pages/TrackedJobs"));
const Applications = lazy(() => import("./pages/Applications"));
const Profile = lazy(() => import("./pages/Profile"));
const SavedSearches = lazy(() => import("./pages/SavedSearches"));
const Export = lazy(() => import("./pages/Export"));
const Outreach = lazy(() => import("./pages/Outreach"));
const Consultancies = lazy(() => import("./pages/Consultancies"));
const People = lazy(() => import("./pages/People"));
const Portals = lazy(() => import("./pages/Portals"));
const Admin = lazy(() => import("./pages/Admin"));
const Privacy = lazy(() => import("./pages/Privacy"));
const NotFound = lazy(() => import("./pages/NotFound"));

function App() {
  useEffect(() => {
    document.title = "SweJobs";
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          {/* By default Router 7 leaves the old page up, with no spinner, until the next one has downloaded. */}
          <BrowserRouter useTransitions={false}>
            <ErrorBoundary>
              <Suspense
                fallback={
                  <div className="flex min-h-screen items-center justify-center" role="status" aria-label="Loading">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  </div>
                }
              >
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/auth" element={<Auth />} />
                <Route
                  path="/jobs"
                  element={
                    <ErrorBoundary>
                      <Jobs />
                    </ErrorBoundary>
                  }
                />
                <Route path="/explore" element={<ExploreRedirect />} />
                <Route path="/jobs/:id" element={<JobDetail />} />
                <Route path="/tracked" element={<TrackedJobs />} />
                <Route path="/applications" element={<Applications />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/resumes" element={<Profile />} />
                <Route path="/outreach" element={<Outreach />} />
                <Route path="/outreach/employers" element={<OpenDoors />} />
                <Route path="/outreach/consultancies" element={<Consultancies />} />
                <Route path="/people" element={<People />} />
                <Route path="/portals" element={<Portals />} />
                <Route path="/companies" element={<Navigate to="/jobs" replace />} />
                <Route path="/searches" element={<SavedSearches />} />
                <Route path="/export" element={<Export />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              </Suspense>
            </ErrorBoundary>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
