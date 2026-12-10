import { Navigate, useLocation } from "react-router-dom";

/** /explore is the name in the nav; the page lives at /jobs. Keeps the query (search, lens) intact. */
export function ExploreRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: "/jobs", search, hash }} replace />;
}
