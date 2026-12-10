"""The owner's SweJobs data in Supabase, read and written with the service-role key on this PC only.

Every query and insert is scoped to one user id (SWEJOBS_USER_ID, or the single user_profile row).
Writes mirror the app: the same application request_id, the same tracked status, the same feedback
events, so "I applied" in the app and in Claude never create duplicates.
"""

from __future__ import annotations

import re
from typing import Any

import httpx

JOB_COLUMNS = (
    "id,headline,employer_name,company_canonical,source_name,source_url,municipality,region,"
    "published_at,application_deadline,description,lang,swedish_required,citizenship_required,"
    "security_clearance_required,is_active,is_relevant,role_family,career_stage,years_required_min,"
    "is_grad_program,company_tier,reason_codes"
)
RESUME_BUCKET = "resume-files"


class StoreError(RuntimeError):
    pass


class Store:
    def __init__(self, url: str, key: str, user_id: str | None = None, client: httpx.Client | None = None):
        if not url or not key:
            raise StoreError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are missing. They come from the repo's .env file.")
        self._client = client or httpx.Client(timeout=20)
        self._rest = f"{url}/rest/v1"
        self._storage = f"{url}/storage/v1"
        self._headers = {"apikey": key, "Authorization": f"Bearer {key}"}
        self._user_id = user_id

    # -- low level -------------------------------------------------------
    def _request(self, method: str, url: str, **kwargs: Any) -> httpx.Response:
        headers = {**self._headers, **kwargs.pop("headers", {})}
        response = self._client.request(method, url, headers=headers, **kwargs)
        if response.status_code >= 400:
            raise StoreError(f"Supabase {method} {url.rsplit('/', 1)[-1]} failed ({response.status_code}): {response.text[:300]}")
        return response

    def _get(self, table: str, params: dict[str, str]) -> list[dict[str, Any]]:
        data = self._request("GET", f"{self._rest}/{table}", params=params).json()
        return data if isinstance(data, list) else []

    def _insert(self, table: str, rows: list[dict[str, Any]] | dict[str, Any], *, on_conflict: str | None = None, ignore_duplicates: bool = False) -> list[dict[str, Any]]:
        prefer = ["return=representation"]
        if ignore_duplicates:
            prefer.append("resolution=ignore-duplicates")
        params = {"on_conflict": on_conflict} if on_conflict else None
        response = self._request("POST", f"{self._rest}/{table}", params=params, json=rows, headers={"Prefer": ",".join(prefer)})
        data = response.json() if response.content else []
        return data if isinstance(data, list) else []

    def _patch(self, table: str, filters: dict[str, str], values: dict[str, Any]) -> None:
        self._request("PATCH", f"{self._rest}/{table}", params=filters, json=values)

    # -- who -------------------------------------------------------------
    def user_id(self) -> str:
        if self._user_id:
            return self._user_id
        rows = self._get("user_profile", {"select": "user_id", "limit": "2"})
        if len(rows) != 1:
            raise StoreError("Can't tell whose SweJobs this is. Set SWEJOBS_USER_ID in the connector's settings.")
        self._user_id = str(rows[0]["user_id"])
        return self._user_id

    # -- reads -----------------------------------------------------------
    def job(self, job_id: int) -> dict[str, Any] | None:
        rows = self._get("jobs", {"select": JOB_COLUMNS, "id": f"eq.{int(job_id)}", "limit": "1"})
        return rows[0] if rows else None

    def search_jobs(self, query: str, limit: int = 8) -> list[dict[str, Any]]:
        cleaned = re.sub(r"[^\w\s&+#.-]", " ", query, flags=re.UNICODE)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        columns = "id,headline,employer_name,municipality,published_at,application_deadline,source_name,source_url,is_relevant"
        params = {"select": columns, "is_active": "eq.true", "order": "published_at.desc.nullslast", "limit": str(max(1, min(limit, 25)))}
        if cleaned:
            pattern = f"*{cleaned}*"
            params["or"] = f'(headline.ilike."{pattern}",employer_name.ilike."{pattern}",company_canonical.ilike."{pattern}")'
        return self._get("jobs", params)

    def profile(self) -> dict[str, Any] | None:
        rows = self._get("user_profile", {"select": "*", "user_id": f"eq.{self.user_id()}", "limit": "1"})
        return rows[0] if rows else None

    def default_resume(self) -> dict[str, Any] | None:
        rows = self._get(
            "resume_versions",
            {
                "select": "id,label,file_name,storage_path,mime_type,parsed_text",
                "user_id": f"eq.{self.user_id()}",
                "order": "is_default.desc,created_at.desc",
                "limit": "1",
            },
        )
        return rows[0] if rows else None

    def download_resume(self, storage_path: str) -> bytes:
        return self._request("GET", f"{self._storage}/object/{RESUME_BUCKET}/{storage_path}").content

    def outreach_settings(self) -> dict[str, Any] | None:
        rows = self._get("outreach_settings", {"select": "apps_script_url,apps_script_secret", "user_id": f"eq.{self.user_id()}", "limit": "1"})
        return rows[0] if rows else None

    def application_for(self, job_id: int) -> dict[str, Any] | None:
        rows = self._get("applications", {"select": "id,status,created_at", "user_id": f"eq.{self.user_id()}", "job_id": f"eq.{int(job_id)}", "limit": "1"})
        return rows[0] if rows else None

    # -- writes ----------------------------------------------------------
    def mark_applied(self, job: dict[str, Any], note: str | None = None) -> dict[str, str]:
        """Add the job to Applications (once), move a saved job to applied, and record the signal."""
        uid = self.user_id()
        job_id = int(job["id"])
        existing = self.application_for(job_id)
        if existing:
            application = f"already in Applications ({existing.get('status') or 'applied'})"
        else:
            row = {
                "user_id": uid,
                "job_id": job_id,
                "company": job.get("employer_name") or "Unknown company",
                "job_title": job.get("headline") or f"Job #{job_id}",
                "status": "applied",
                "job_url": job.get("source_url") or "",
                "source": "swejobs",
                "request_id": f"swejobs-{uid}-{job_id}",
            }
            if note:
                row["notes"] = note
            self._insert("applications", row, on_conflict="user_id,request_id", ignore_duplicates=True)
            application = "added to Applications"

        tracked = self._get("tracked_jobs", {"select": "id,status", "user_id": f"eq.{uid}", "job_id": f"eq.{job_id}", "limit": "1"})
        if not tracked:
            self._insert("tracked_jobs", {"user_id": uid, "job_id": job_id, "status": "applied"}, on_conflict="user_id,job_id", ignore_duplicates=True)
        elif tracked[0].get("status") == "saved":
            self._patch("tracked_jobs", {"id": f"eq.{tracked[0]['id']}"}, {"status": "applied"})

        self.record_feedback(job, "apply")
        return {"application": application}

    def record_feedback(self, job: dict[str, Any], signal: str) -> None:
        row = {
            "user_id": self.user_id(),
            "job_id": int(job["id"]),
            "job_external_key": (job.get("source_url") or "").strip() or f"job:{job['id']}",
            "signal_type": signal,
            "employer_name": job.get("employer_name"),
            "role_family": job.get("role_family"),
            "job_title": job.get("headline"),
        }
        try:
            self._insert("job_feedback_events", row)
        except StoreError as error:
            # Before migration 20261214120000 the table has no job_title column.
            if "job_title" not in str(error):
                return
            row.pop("job_title")
            try:
                self._insert("job_feedback_events", row)
            except StoreError:
                return

    def log_touch(
        self,
        *,
        name: str,
        email: str,
        company: str,
        title: str | None,
        role: str,
        message: str,
        job_id: int,
        follow_up_on: str,
    ) -> str:
        """Save the person to People (once) and log an email touch with a follow-up date."""
        uid = self.user_id()
        email = email.strip().lower()
        found = self._get("recruiters", {"select": "id", "user_id": f"eq.{uid}", "email": f"eq.{email}", "limit": "1"})
        if found:
            recruiter_id = str(found[0]["id"])
        else:
            created = self._insert(
                "recruiters",
                {"user_id": uid, "name": name or email, "email": email, "company": company, "title": title, "notes": f"About: {role}"},
            )
            if not created:
                raise StoreError("Couldn't save the person to People.")
            recruiter_id = str(created[0]["id"])
        application = self.application_for(job_id)
        self._insert(
            "outreach_touches",
            {
                "user_id": uid,
                "recruiter_id": recruiter_id,
                "application_id": application["id"] if application else None,
                "channel": "email",
                "message": message[:4000],
                "follow_up_on": follow_up_on,
            },
        )
        return recruiter_id
