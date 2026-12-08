import { Navigate } from "react-router-dom";

/** Saved Jobs now lives in the Pipeline's "Saved" tab. */
export default function TrackedJobs() {
  return <Navigate to="/applications?stage=saved" replace />;
}
