from __future__ import annotations

import hashlib
import json
import logging
from collections.abc import Iterable
from datetime import UTC, datetime
from urllib.parse import quote
from typing import Any

from supabase import Client, create_client

from .retry_utils import is_permanent_db_error, run_with_backoff

logger = logging.getLogger(__name__)


def payload_hash(payload: dict[str, Any]) -> str:
    text = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


class SupabaseStorage:
    def __init__(self, *, url: str, service_role_key: str, batch_size: int = 200) -> None:
        self.client: Client = create_client(url, service_role_key)
        self.batch_size = batch_size

    def _chunked(self, rows: list[dict[str, Any]], chunk_size: int | None = None) -> Iterable[list[dict[str, Any]]]:
        size = chunk_size or self.batch_size
        for i in range(0, len(rows), size):
            yield rows[i : i + size]

    # One `in.(...)` filter must fit in a request URL PostgREST accepts and in
    # one 1,000-row response. Long links (Arbeitnow) blew the URL at 200 per batch.
    _IN_FILTER_CHAR_BUDGET = 6000
    _IN_FILTER_MAX_ITEMS = 200
    # A job can have ~45 tags at most, usually under 10; 20 jobs always fit under the row cap.
    _TAG_LOOKUP_MAX_JOBS = 20

    @classmethod
    def _in_batches(cls, values: list[Any], *, max_items: int | None = None) -> Iterable[list[Any]]:
        limit = max(1, max_items or cls._IN_FILTER_MAX_ITEMS)
        batch: list[Any] = []
        used = 0
        for value in values:
            cost = len(quote(f'"{value}"', safe="")) + 3
            if batch and (len(batch) >= limit or used + cost > cls._IN_FILTER_CHAR_BUDGET):
                yield batch
                batch, used = [], 0
            batch.append(value)
            used += cost
        if batch:
            yield batch

    def _execute(self, fn, *, context: str):
        return run_with_backoff(fn, retries=5, context=context, should_retry=lambda exc: not is_permanent_db_error(exc))

    @staticmethod
    def _is_missing_function(exc: Exception) -> bool:
        text = str(getattr(exc, "code", "") or "") + " " + str(exc)
        return "PGRST202" in text or "Could not find the function" in text

    def run_retention(self, *, max_rows_per_table: int = 20000) -> dict[str, int] | None:
        """Call the SQL run_retention() (driven by retention_policies). None if not migrated yet."""
        try:
            response = self.client.rpc("run_retention", {"p_max_rows_per_table": int(max_rows_per_table)}).execute()
        except Exception as exc:  # noqa: BLE001
            if self._is_missing_function(exc):
                return None
            raise
        return {str(row["table_name"]): int(row["deleted"] or 0) for row in (response.data or [])}

    def db_size_report(self) -> dict[str, Any] | None:
        """{'database_bytes': int, 'tables': [...]}; None if the migration isn't applied yet."""
        try:
            response = self.client.rpc("db_size_report", {}).execute()
        except Exception as exc:  # noqa: BLE001
            if self._is_missing_function(exc):
                return None
            raise
        data = response.data
        if isinstance(data, list):
            data = data[0] if data else None
        return data if isinstance(data, dict) else None

    def fetch_retention_policies(self) -> list[dict[str, Any]] | None:
        try:
            response = self.client.table("retention_policies").select(
                "table_name,time_column,keep_days,extra_filter,note"
            ).order("table_name").execute()
        except Exception:  # noqa: BLE001
            return None
        return list(response.data or [])

    # Keys travel in the URL as `key=in.(...)`; hundreds of them make a URL PostgREST rejects (400).
    _STATE_KEYS_PER_REQUEST = 100

    def get_ingestion_state(self, keys: list[str] | None = None) -> dict[str, str]:
        if not keys:
            response = self._execute(
                lambda: self.client.table("ingestion_state").select("key,value").execute(), context="select ingestion_state"
            )
            return {row["key"]: row["value"] for row in (response.data or [])}
        state: dict[str, str] = {}
        unique_keys = list(dict.fromkeys(keys))
        for start in range(0, len(unique_keys), self._STATE_KEYS_PER_REQUEST):
            batch = unique_keys[start : start + self._STATE_KEYS_PER_REQUEST]
            response = self._execute(
                lambda batch=batch: self.client.table("ingestion_state").select("key,value").in_("key", batch).execute(),
                context="select ingestion_state",
            )
            state.update({row["key"]: row["value"] for row in (response.data or [])})
        return state

    def count_jobs_with_raw_json_before(self, cutoff_iso: str) -> int:
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id", count="exact")
            .not_.is_("raw_json", "null")
            .lt("published_at", cutoff_iso)
            .limit(1)
            .execute(),
            context="count jobs with raw_json before cutoff",
        )
        return int(response.count or 0)

    def count_inactive_jobs_before(self, cutoff_iso: str) -> int:
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id", count="exact")
            .eq("is_active", False)
            .lt("published_at", cutoff_iso)
            .limit(1)
            .execute(),
            context="count inactive jobs before cutoff",
        )
        return int(response.count or 0)

    def count_active_jobs_past_deadline(self, deadline_before: str) -> int:
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id", count="exact")
            .eq("is_active", True)
            .lt("application_deadline_date", deadline_before)
            .limit(1)
            .execute(),
            context="count active jobs past deadline",
        )
        return int(response.count or 0)

    def count_job_events_before(self, cutoff_iso: str) -> int:
        response = self._execute(
            lambda: self.client.table("job_events")
            .select("id", count="exact")
            .lt("event_time", cutoff_iso)
            .limit(1)
            .execute(),
            context="count job events before cutoff",
        )
        return int(response.count or 0)

    def count_weekly_digests_before(self, cutoff_iso: str) -> int:
        response = self._execute(
            lambda: self.client.table("weekly_digests")
            .select("id", count="exact")
            .lt("generated_at", cutoff_iso)
            .limit(1)
            .execute(),
            context="count digests before cutoff",
        )
        return int(response.count or 0)

    def count_in_app_alerts_before_retention(
        self,
        *,
        unread_created_before: str,
        read_read_before: str,
    ) -> int:
        response = self._execute(
            lambda: self.client.table("in_app_alerts")
            .select("id", count="exact")
            .gt("id", 0)
            .or_(
                f"and(read_at.is.null,created_at.lt.{unread_created_before}),"
                f"and(read_at.not.is.null,read_at.lt.{read_read_before})"
            )
            .limit(1)
            .execute(),
            context="count in_app_alerts before retention cutoffs",
        )
        return int(response.count or 0)

    def fetch_in_app_alert_ids_before_retention_with_cursor(
        self,
        *,
        unread_created_before: str,
        read_read_before: str,
        after_id: int = 0,
        limit: int = 500,
    ) -> list[int]:
        response = self._execute(
            lambda: self.client.table("in_app_alerts")
            .select("id")
            .gt("id", after_id)
            .or_(
                f"and(read_at.is.null,created_at.lt.{unread_created_before}),"
                f"and(read_at.not.is.null,read_at.lt.{read_read_before})"
            )
            .order("id", desc=False)
            .limit(limit)
            .execute(),
            context="fetch in_app_alerts ids before retention cutoffs",
        )
        return [int(row["id"]) for row in (response.data or []) if row.get("id") is not None]

    def delete_in_app_alerts_by_ids(self, alert_ids: list[int]) -> int:
        if not alert_ids:
            return 0
        deleted = 0
        for chunk in self._chunked([{"id": alert_id} for alert_id in alert_ids], chunk_size=self.batch_size):
            ids = [int(row["id"]) for row in chunk]
            self._execute(
                lambda ids=ids: self.client.table("in_app_alerts").delete().in_("id", ids).execute(),
                context="delete in_app_alerts by ids",
            )
            deleted += len(ids)
        return deleted

    def count_active_jobs(self) -> int:
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id", count="exact")
            .eq("is_active", True)
            .limit(1)
            .execute(),
            context="count active jobs",
        )
        return int(response.count or 0)

    def upsert_ingestion_state(self, values: dict[str, str]) -> None:
        rows = [{"key": k, "value": v, "updated_at": datetime.now(UTC).isoformat()} for k, v in values.items()]
        self._execute(
            lambda: self.client.table("ingestion_state").upsert(rows, on_conflict="key").execute(),
            context="upsert ingestion_state",
        )

    def fetch_job_ids_with_raw_json_before(self, *, cutoff_iso: str, limit: int = 500) -> list[int]:
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id")
            .not_.is_("raw_json", "null")
            .lt("published_at", cutoff_iso)
            .order("id")
            .limit(limit)
            .execute(),
            context="fetch job ids with raw_json before cutoff",
        )
        return [int(row["id"]) for row in (response.data or []) if row.get("id") is not None]

    def fetch_inactive_job_ids_before(self, *, cutoff_iso: str, limit: int = 500) -> list[int]:
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id")
            .eq("is_active", False)
            .lt("published_at", cutoff_iso)
            .order("id")
            .limit(limit)
            .execute(),
            context="fetch inactive job ids before cutoff",
        )
        return [int(row["id"]) for row in (response.data or []) if row.get("id") is not None]

    def fetch_inactive_job_ids_before_with_cursor(
        self,
        *,
        cutoff_iso: str,
        after_id: int = 0,
        limit: int = 500,
    ) -> list[int]:
        """Fetch inactive jobs before cutoff by ascending id cursor."""
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id")
            .eq("is_active", False)
            .lt("published_at", cutoff_iso)
            .gt("id", int(after_id))
            .order("id")
            .limit(limit)
            .execute(),
            context="fetch inactive job ids before cutoff with cursor",
        )
        return [int(row["id"]) for row in (response.data or []) if row.get("id") is not None]

    def fetch_active_jobs_past_deadline(self, *, deadline_before: str, limit: int = 500) -> list[dict[str, Any]]:
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id,application_deadline_date")
            .eq("is_active", True)
            .lt("application_deadline_date", deadline_before)
            .order("id")
            .limit(limit)
            .execute(),
            context="fetch active jobs past deadline",
        )
        return response.data or []

    def fetch_active_jobs_with_url_like(self, pattern: str, *, limit: int = 60) -> list[dict[str, Any]]:
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id,source_url,payload_hash")
            .eq("is_active", True)
            .like("source_url", pattern)
            .order("id")
            .limit(limit)
            .execute(),
            context="fetch active jobs by source_url pattern",
        )
        return response.data or []

    def fetch_active_jobtech_after(self, *, after_id: int, limit: int) -> list[dict[str, Any]]:
        """Active JobTech ads by id, for the liveness check's rotating batches."""
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id,payload_hash")
            .eq("is_active", True)
            .eq("source_kind", "jobtech")
            .gt("id", int(after_id))
            .order("id")
            .limit(int(limit))
            .execute(),
            context="fetch active JobTech ads for liveness check",
        )
        return response.data or []

    def fetch_active_jobtech_no_deadline_before(self, *, published_before: str, limit: int = 500) -> list[dict[str, Any]]:
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id,published_at,payload_hash")
            .eq("is_active", True)
            # Public boards (NAV, Arbeitnow) never say when an ad closes either.
            .in_("source_kind", ["jobtech", "public_board"])
            .is_("application_deadline_date", "null")
            .lt("published_at", published_before)
            .order("id")
            .limit(limit)
            .execute(),
            context="fetch active no-deadline JobTech jobs before cutoff",
        )
        return response.data or []

    def fetch_job_event_ids_before(self, *, cutoff_iso: str, limit: int = 500) -> list[int]:
        response = self._execute(
            lambda: self.client.table("job_events")
            .select("id")
            .lt("event_time", cutoff_iso)
            .order("id")
            .limit(limit)
            .execute(),
            context="fetch job_event ids before cutoff",
        )
        return [int(row["id"]) for row in (response.data or []) if row.get("id") is not None]

    def fetch_weekly_digest_ids_before(self, *, cutoff_iso: str, limit: int = 500) -> list[int]:
        response = self._execute(
            lambda: self.client.table("weekly_digests")
            .select("id")
            .lt("generated_at", cutoff_iso)
            .order("id")
            .limit(limit)
            .execute(),
            context="fetch digest ids before cutoff",
        )
        return [int(row["id"]) for row in (response.data or []) if row.get("id") is not None]

    def clear_raw_json_for_job_ids(self, job_ids: list[int]) -> int:
        if not job_ids:
            return 0
        for batch in self._in_batches(job_ids):
            self._execute(
                lambda batch=batch: self.client.table("jobs")
                .update({"raw_json": None})
                .in_("id", batch)
                .execute(),
                context="clear raw_json for jobs",
            )
        return len(job_ids)

    def delete_jobs_by_ids(self, job_ids: list[int]) -> int:
        if not job_ids:
            return 0
        for batch in self._in_batches(job_ids):
            self._execute(
                lambda batch=batch: self.client.table("jobs").delete().in_("id", batch).execute(),
                context="delete jobs by ids",
            )
        return len(job_ids)

    def delete_job_events_by_ids(self, event_ids: list[int]) -> int:
        if not event_ids:
            return 0
        for batch in self._in_batches(event_ids):
            self._execute(
                lambda batch=batch: self.client.table("job_events").delete().in_("id", batch).execute(),
                context="delete job_events by ids",
            )
        return len(event_ids)

    def delete_weekly_digests_by_ids(self, digest_ids: list[int]) -> int:
        if not digest_ids:
            return 0
        for batch in self._in_batches(digest_ids):
            self._execute(
                lambda batch=batch: self.client.table("weekly_digests").delete().in_("id", batch).execute(),
                context="delete weekly_digests by ids",
            )
        return len(digest_ids)

    def fetch_existing_jobs(self, job_ids: list[int]) -> dict[int, dict[str, Any]]:
        if not job_ids:
            return {}

        found: dict[int, dict[str, Any]] = {}
        for batch in self._in_batches(job_ids):
            response = self._execute(
                lambda batch=batch: self.client.table("jobs").select(
                    "id,payload_hash,is_active,years_required_min,career_stage,swedish_required,"
                    "citizenship_required,security_clearance_required"
                ).in_("id", batch).execute(),
                context="select existing jobs",
            )
            for row in response.data or []:
                found[int(row["id"])] = row
        return found

    def fetch_jobs_by_source_urls(self, urls: list[str]) -> dict[str, dict[str, Any]]:
        normalized = [str(url).strip() for url in urls if str(url).strip()]
        if not normalized:
            return {}

        by_url: dict[str, dict[str, Any]] = {}
        for values in self._in_batches(normalized):
            response = self._execute(
                lambda values=values: self.client.table("jobs")
                .select("id,source_url,is_active,source_kind,source_provider,source_company_key,employer_name")
                .in_("source_url", values)
                .execute(),
                context="select jobs by source_url",
            )
            for row in response.data or []:
                source_url = str(row.get("source_url") or "").strip()
                if source_url:
                    by_url[source_url] = row
        return by_url

    def fetch_active_ats_jobs_for_companies(self, companies: list[str], *, limit: int = 5000) -> list[dict[str, Any]]:
        normalized = sorted({str(company).strip().lower() for company in companies if str(company).strip()})
        if not normalized:
            return []

        rows: list[dict[str, Any]] = []
        for chunk in self._chunked([{"company": value} for value in normalized], chunk_size=100):
            values = [row["company"] for row in chunk]
            rows.extend(
                self._fetch_all_pages(
                    lambda values=values: self.client.table("jobs")
                    .select("id,headline,employer_name,company_canonical,municipality,region,source_kind,is_active")
                    .eq("is_active", True)
                    .eq("source_kind", "direct_company_ats")
                    .in_("company_canonical", values)
                    .order("id"),
                    context="select active ats jobs for dedup",
                    max_rows=limit,
                )
            )
        return rows[:limit]

    def fetch_active_jobtech_reingest_batch(
        self,
        *,
        after_id: int = 0,
        limit: int = 200,
    ) -> list[dict[str, Any]]:
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id,source_url,raw_json")
            .eq("is_active", True)
            .eq("source_kind", "jobtech")
            .gt("id", int(after_id))
            .order("id")
            .limit(max(1, int(limit)))
            .execute(),
            context="fetch active JobTech rows for bounded re-ingest",
        )
        return response.data or []

    # ------------------------------------------------------------------
    # Safety helpers for FK-aware inactive-job purge
    # ------------------------------------------------------------------

    def fetch_referenced_job_ids(self, job_ids: list[int]) -> set[int]:
        """Return job ids referenced by tracked_jobs or applications.

        This helper is fail-safe: if a reference query fails for a chunk, that
        whole chunk is treated as referenced and therefore preserved.
        """
        if not job_ids:
            return set()

        referenced: set[int] = set()
        chunk_size = max(1, self.batch_size)
        for start in range(0, len(job_ids), chunk_size):
            ids = [int(value) for value in job_ids[start : start + chunk_size]]

            try:
                tracked = self._execute(
                    lambda ids=ids: self.client.table("tracked_jobs")
                    .select("job_id")
                    .in_("job_id", ids)
                    .execute(),
                    context="fetch tracked_jobs references",
                )
                for row in tracked.data or []:
                    if row.get("job_id") is not None:
                        referenced.add(int(row["job_id"]))
            except Exception:
                referenced.update(ids)
                continue

            try:
                applications = self._execute(
                    lambda ids=ids: self.client.table("applications")
                    .select("job_id")
                    .in_("job_id", ids)
                    .not_.is_("job_id", "null")
                    .execute(),
                    context="fetch applications references",
                )
                for row in applications.data or []:
                    if row.get("job_id") is not None:
                        referenced.add(int(row["job_id"]))
            except Exception:
                referenced.update(ids)

        return referenced

    def fetch_inactive_job_ids_after(self, *, after_id: int = 0, limit: int = 500) -> list[int]:
        """Fetch inactive jobs by ascending id cursor (id > after_id)."""
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id")
            .eq("is_active", False)
            .gt("id", after_id)
            .order("id")
            .limit(limit)
            .execute(),
            context="fetch inactive job ids after cursor",
        )
        return [int(row["id"]) for row in (response.data or []) if row.get("id") is not None]

    def fetch_active_jobs_for_company_source(
        self,
        *,
        source_provider: str,
        source_company_key: str,
    ) -> list[dict[str, Any]]:
        if not source_provider or not source_company_key:
            return []

        # Filter by company on the server and never download raw_json: this query runs for
        # every feed on every cycle, so pulling a whole provider's rows was an egress sink.
        quoted_key = '"' + str(source_company_key).replace('"', "") + '"'
        rows = self._fetch_all_pages(
            lambda: self.client.table("jobs")
            .select("id,source_url,payload_hash,source_company_key,company_canonical")
            .eq("is_active", True)
            .eq("source_provider", source_provider)
            .or_(
                f"source_company_key.eq.{quoted_key},"
                f"and(source_company_key.is.null,company_canonical.eq.{quoted_key})"
            )
            .order("id"),
            context="fetch active jobs for company source",
            max_rows=2000,
        )
        return [
            row
            for row in rows
            if str(row.get("source_company_key") or row.get("company_canonical") or "").strip() == source_company_key
        ]

    def deactivate_jobs(self, job_ids: list[int], *, removed_at: str) -> int:
        if not job_ids:
            return 0

        payload = {
            "is_active": False,
            "removed_at": removed_at,
            "updated_at": removed_at,
        }
        for batch in self._in_batches(job_ids):
            self._execute(
                lambda batch=batch, payload=payload: self.client.table("jobs").update(payload).in_("id", batch).execute(),
                context="deactivate jobs",
            )
        return len(job_ids)

    def upsert_jobs(self, rows: list[dict[str, Any]]) -> None:
        if not rows:
            return

        for chunk in self._chunked(rows):
            self._execute(
                lambda chunk=chunk: self.client.table("jobs").upsert(chunk, on_conflict="id").execute(),
                context="upsert jobs",
            )

    def replace_job_tags(self, tags_by_job_id: dict[int, list[str]], *, keep_existing: bool = False) -> None:
        if not tags_by_job_id:
            return

        # Diff instead of delete-and-reinsert: only touch tags that actually changed.
        job_ids = [int(job_id) for job_id in tags_by_job_id.keys()]
        current: dict[int, set[str]] = {job_id: set() for job_id in job_ids}
        for chunk_ids in self._in_batches(job_ids, max_items=self._TAG_LOOKUP_MAX_JOBS):
            response = self._execute(
                lambda chunk_ids=chunk_ids: self.client.table("job_tags")
                .select("job_id,tag")
                .in_("job_id", chunk_ids)
                .execute(),
                context="select current job tags",
            )
            for row in response.data or []:
                current.setdefault(int(row["job_id"]), set()).add(str(row["tag"]))

        rows: list[dict[str, Any]] = []
        for job_id, tags in tags_by_job_id.items():
            job_id = int(job_id)
            wanted = set(tags)
            stale = sorted(current.get(job_id, set()) - wanted)
            if stale and not keep_existing:
                self._execute(
                    lambda job_id=job_id, stale=stale: self.client.table("job_tags")
                    .delete()
                    .eq("job_id", job_id)
                    .in_("tag", stale)
                    .execute(),
                    context="delete stale job tags",
                )
            for tag in sorted(wanted - current.get(job_id, set())):
                rows.append({"job_id": job_id, "tag": tag})

        for chunk in self._chunked(rows):
            self._execute(
                lambda chunk=chunk: self.client.table("job_tags").insert(chunk).execute(),
                context="insert job tags",
            )

    def insert_job_events(self, events: list[dict[str, Any]]) -> None:
        if not events:
            return

        for chunk in self._chunked(events):
            self._execute(
                lambda chunk=chunk: self.client.table("job_events").insert(chunk).execute(),
                context="insert job events",
            )

    def persist_batch(
        self,
        *,
        jobs: list[dict[str, Any]],
        tags_by_job_id: dict[int, list[str]],
        events: list[dict[str, Any]],
    ) -> None:
        self.upsert_jobs(jobs)
        self.replace_job_tags(tags_by_job_id)
        self.insert_job_events(events)

    def upsert_taxonomy(self, concepts: list[dict[str, Any]]) -> int:
        if not concepts:
            return 0

        rows: list[dict[str, Any]] = []
        for concept in concepts:
            concept_id = concept.get("id") or concept.get("concept_id") or concept.get("taxonomy/id")
            concept_type = (
                concept.get("type")
                or concept.get("concept_type")
                or concept.get("taxonomy/type")
                or "unknown"
            )
            label = (
                concept.get("preferred_label")
                or concept.get("label")
                or concept.get("taxonomy/preferred-label")
            )
            if not concept_id or not label:
                continue
            rows.append(
                {
                    "concept_id": str(concept_id),
                    "concept_type": str(concept_type),
                    "preferred_label": str(label),
                    "ssyk_code": concept.get("ssyk_code") or concept.get("taxonomy/ssyk-code"),
                    "parent_id": concept.get("parent_id") or concept.get("taxonomy/parent-id"),
                    "cached_at": datetime.now(UTC).isoformat(),
                }
            )

        for chunk in self._chunked(rows):
            self._execute(
                lambda chunk=chunk: self.client.table("taxonomy_cache").upsert(chunk, on_conflict="concept_id").execute(),
                context="upsert taxonomy",
            )
        return len(rows)

    def fetch_jobs_between(self, period_start: str, period_end: str, *, target_only: bool) -> list[dict[str, Any]]:
        def build():
            query = (
                self.client.table("jobs")
                .select("id,headline,employer_name,lang,remote_flag,role_family,published_at,is_active,is_target_role,is_noise")
                .gte("published_at", period_start)
                .lt("published_at", period_end)
                .eq("is_active", True)
            )
            if target_only:
                query = query.eq("is_target_role", True)
            return query.order("id")

        return self._fetch_all_pages(build, context="fetch jobs between", max_rows=10000)

    def fetch_jobs_needing_translation(self, *, limit: int = 20) -> list[dict[str, Any]]:
        normalized_limit = max(1, min(int(limit), 200))
        by_id: dict[int, dict[str, Any]] = {}

        headline_missing = self._execute(
            lambda: self.client.table("jobs")
            .select("id,headline,description,headline_en,description_en,lang,is_active")
            .eq("is_active", True)
            .eq("lang", "sv")
            .is_("headline_en", "null")
            .order("updated_at", desc=True)
            .limit(normalized_limit)
            .execute(),
            context="fetch jobs missing headline_en translation",
        )
        for row in headline_missing.data or []:
            if row.get("id") is None:
                continue
            by_id[int(row["id"])] = row

        if len(by_id) < normalized_limit:
            description_missing = self._execute(
                lambda: self.client.table("jobs")
                .select("id,headline,description,headline_en,description_en,lang,is_active")
                .eq("is_active", True)
                .eq("lang", "sv")
                .is_("description_en", "null")
                .order("updated_at", desc=True)
                .limit(normalized_limit)
                .execute(),
                context="fetch jobs missing description_en translation",
            )
            for row in description_missing.data or []:
                if row.get("id") is None:
                    continue
                by_id[int(row["id"])] = row

        rows = list(by_id.values())
        rows.sort(key=lambda row: int(row.get("id") or 0), reverse=True)
        return rows[:normalized_limit]

    def update_job_translation(self, *, job_id: int, values: dict[str, Any]) -> None:
        if not values:
            return
        payload = dict(values)
        payload["updated_at"] = datetime.now(UTC).isoformat()
        self._execute(
            lambda: self.client.table("jobs").update(payload).eq("id", int(job_id)).execute(),
            context="update job translation fields",
        )

    def fetch_tags_for_jobs(self, job_ids: list[int]) -> list[dict[str, Any]]:
        if not job_ids:
            return []
        rows: list[dict[str, Any]] = []
        for batch in self._in_batches(job_ids, max_items=self._TAG_LOOKUP_MAX_JOBS):
            response = self._execute(
                lambda batch=batch: self.client.table("job_tags").select("job_id,tag").in_("job_id", batch).execute(),
                context="fetch job tags",
            )
            rows.extend(response.data or [])
        return rows

    def fetch_event_counts(self, event_type: str, period_start: str, period_end: str) -> int:
        response = self._execute(
            lambda: self.client.table("job_events")
            .select("id", count="exact")
            .eq("event_type", event_type)
            .gte("event_time", period_start)
            .lt("event_time", period_end)
            .limit(1)
            .execute(),
            context=f"fetch {event_type} event count",
        )
        return int(response.count or 0)

    def upsert_weekly_digest(self, *, period_start: str, period_end: str, digest_json: dict[str, Any]) -> None:
        row = {
            "period_start": period_start,
            "period_end": period_end,
            "generated_at": datetime.now(UTC).isoformat(),
            "digest_json": digest_json,
        }
        self._execute(
            lambda: self.client.table("weekly_digests").insert(row).execute(),
            context="insert weekly digest",
        )

    def sample_target_jobs(self, *, limit: int = 50) -> list[dict[str, Any]]:
        response = self._execute(
            lambda: self.client.table("jobs")
            .select(
                "id,headline,employer_name,company_canonical,company_tier,role_family,"
                "role_family_confidence,career_stage,is_grad_program,years_required_min,swedish_required,consultancy_flag,"
                "citizenship_required,security_clearance_required,is_target_role,is_noise,relevance_score,"
                "reason_codes,published_at,is_active"
            )
            .eq("is_active", True)
            .eq("is_target_role", True)
            .order("relevance_score", desc=True)
            .order("published_at", desc=True)
            .limit(limit)
            .execute(),
            context="sample target jobs",
        )
        return response.data or []

    def fetch_active_jobs_for_coverage(self, *, limit: int = 10000) -> list[dict[str, Any]]:
        return self._fetch_all_pages(
            lambda: self.client.table("jobs")
            .select(
                "id,company_canonical,employer_name,source_kind,source_feed_key,source_url,"
                "is_target_role,is_noise,is_direct_company_source"
            )
            .eq("is_active", True)
            .order("id"),
            context="fetch active jobs for useful coverage",
            max_rows=max(1, int(limit)),
        )

    def fetch_active_jobs_for_graduate_count(self, *, limit: int = 20000) -> list[dict[str, Any]]:
        return self._fetch_all_pages(
            lambda: self.client.table("jobs")
            .select(
                "id,headline,is_active,is_noise,relevance_score,career_stage,is_grad_program,"
                "years_required_min,swedish_required,citizenship_required,security_clearance_required,reason_codes"
            )
            .eq("is_active", True)
            .order("id"),
            context="fetch active jobs for graduate count",
            max_rows=max(1, int(limit)),
        )

    # Normalized columns that let a stored job be classified again without its raw payload.
    _RECLASSIFY_FIELDS = (
        "id,raw_json,payload_hash,is_active,"
        "headline,description,employer_name,employer_id,"
        "municipality,municipality_code,region,region_code,"
        "occupation_id,occupation_label,ssyk_code,"
        "employment_type,working_hours,source_url,application_deadline,reason_codes,"
        "published_at,updated_at,lang,remote_flag,"
        "source_name,source_provider,source_kind,source_company_key,is_direct_company_source,source_feed_key"
    )
    # LIKE pattern for a text of 200 characters or more.
    _FULL_TEXT_LIKE = "_" * 200 + "%"

    def fetch_active_ads_without_text(self, *, provider: str, after_id: int, limit: int) -> list[dict[str, Any]]:
        """Relevant open jobs from one board that have no ad text (or only a department name)."""
        response = self._execute(
            lambda: self.client.table("jobs")
            .select(self._RECLASSIFY_FIELDS)
            .eq("is_active", True)
            .eq("is_target_role", True)
            .eq("source_provider", provider)
            .or_(f"description.is.null,description.not.like.{self._FULL_TEXT_LIKE}")
            .gt("id", int(after_id))
            .order("id")
            .limit(int(limit))
            .execute(),
            context="fetch ads without text",
        )
        return response.data or []

    def fetch_active_ads_with_text(self, *, provider: str, limit: int = 500) -> list[dict[str, Any]]:
        """Relevant open jobs from one board whose ad text is saved."""
        response = self._execute(
            lambda: self.client.table("jobs")
            .select("id,source_url,payload_hash")
            .eq("is_active", True)
            .eq("is_target_role", True)
            .eq("source_provider", provider)
            .like("description", self._FULL_TEXT_LIKE)
            .order("id")
            .limit(int(limit))
            .execute(),
            context="fetch ads with text",
        )
        return response.data or []

    def fetch_stored_ad_texts(self, urls: list[str]) -> dict[str, str]:
        """Full ad texts already saved, by the ad's link."""
        found: dict[str, str] = {}
        for batch in self._in_batches(list(dict.fromkeys(url for url in urls if url)), max_items=60):
            response = self._execute(
                lambda batch=batch: self.client.table("jobs")
                .select("source_url,description")
                .in_("source_url", batch)
                .like("description", self._FULL_TEXT_LIKE)
                .execute(),
                context="fetch stored ad texts",
            )
            for row in response.data or []:
                found[str(row["source_url"]).strip()] = str(row["description"])
        return found

    def fetch_jobs_raw_batch(
        self,
        *,
        after_id: int = 0,
        limit: int = 200,
        active_only: bool = False,
    ) -> list[dict[str, Any]]:
        # Include core normalized columns so reclassification can fall back even when raw_json
        # has been compacted to NULL.
        select_fields = self._RECLASSIFY_FIELDS
        query = (
            self.client.table("jobs")
            .select(select_fields)
            .gt("id", int(after_id))
            .order("id")
            .limit(int(limit))
        )
        if active_only:
            query = query.eq("is_active", True)

        response = self._execute(lambda: query.execute(), context="fetch jobs raw batch")
        return response.data or []

    def fetch_jobs_for_companies(
        self,
        *,
        company_names: list[str],
        period_start: str,
        period_end: str,
    ) -> list[dict[str, Any]]:
        if not company_names:
            return []

        rows: list[dict[str, Any]] = []
        for batch in self._in_batches(list(company_names)):
            rows.extend(
                self._fetch_all_pages(
                    lambda batch=batch: self.client.table("jobs")
                    .select("id,headline,employer_name,company_canonical,company_tier,published_at,is_target_role,relevance_score")
                    .eq("is_active", True)
                    .gte("published_at", period_start)
                    .lt("published_at", period_end)
                    .in_("company_canonical", batch)
                    .order("published_at", desc=True)
                    .order("id"),
                    context="fetch jobs for companies",
                    max_rows=10000,
                )
            )
        rows.sort(key=lambda row: str(row.get("published_at") or ""), reverse=True)
        return rows[:10000]

    def delete_demo_data(self, *, confirm: bool) -> None:
        if not confirm:
            raise RuntimeError("Refusing to delete demo data without explicit confirm=True")

        logger.warning("Deleting pipeline seed/demo tables")
        self._execute(
            lambda: self.client.table("job_tags").delete().gt("job_id", 0).execute(),
            context="delete job_tags",
        )
        self._execute(
            lambda: self.client.table("job_events").delete().gt("id", 0).execute(),
            context="delete job_events",
        )
        self._execute(
            lambda: self.client.table("weekly_digests").delete().gt("id", 0).execute(),
            context="delete weekly_digests",
        )
        self._execute(
            lambda: self.client.table("jobs").delete().gt("id", 0).execute(),
            context="delete jobs",
        )
        self._execute(
            lambda: self.client.table("ingestion_state").delete().neq("key", "__none__").execute(),
            context="delete ingestion_state",
        )

    # ------------------------------------------------------------------
    # V3 source-registry / alerts / precision helpers
    # ------------------------------------------------------------------

    def upsert_source_feed_registry_rows(self, rows: list[dict[str, Any]]) -> int:
        if not rows:
            return 0
        now_iso = datetime.now(UTC).isoformat()
        prepared: list[dict[str, Any]] = []
        for row in rows:
            feed_key = str(row.get("feed_key") or "").strip().lower()
            provider = str(row.get("provider") or "").strip().lower()
            company_canonical = str(row.get("company_canonical") or "").strip().lower()
            if not feed_key or not provider or not company_canonical:
                continue
            prepared.append(
                {
                    "feed_key": feed_key,
                    "provider": provider,
                    "company_canonical": company_canonical,
                    "enabled": bool(row.get("enabled", True)),
                    "high_signal_eligible": bool(row.get("high_signal_eligible", False)),
                    "quality_band": str(row.get("quality_band") or "unrated").strip().lower(),
                    "updated_at": now_iso,
                }
            )
        if not prepared:
            return 0

        for chunk in self._chunked(prepared):
            self._execute(
                lambda chunk=chunk: self.client.table("source_feed_registry").upsert(
                    chunk, on_conflict="feed_key"
                ).execute(),
                context="upsert source_feed_registry",
            )
        return len(prepared)

    def fetch_source_feed_registry(self, *, feed_keys: list[str] | None = None) -> list[dict[str, Any]]:
        columns = "feed_key,provider,company_canonical,enabled,high_signal_eligible,quality_band,updated_at,created_at"
        normalized = [str(key).strip().lower() for key in (feed_keys or []) if str(key).strip()]
        if normalized:
            rows: list[dict[str, Any]] = []
            for batch in self._in_batches(normalized):
                response = self._execute(
                    lambda batch=batch: self.client.table("source_feed_registry").select(columns).in_("feed_key", batch).execute(),
                    context="fetch source_feed_registry",
                )
                rows.extend(response.data or [])
            return rows
        return self._fetch_all_pages(
            lambda: self.client.table("source_feed_registry").select(columns).order("feed_key"),
            context="fetch source_feed_registry",
        )

    def _fetch_all_pages(
        self, build_query, *, context: str, max_rows: int | None = None, page_size: int = 1000
    ) -> list[dict[str, Any]]:
        """Read every row (up to `max_rows`); PostgREST returns at most 1,000 rows per request
        whatever `limit` says. `build_query` must return a fresh, ordered query each call."""
        rows: list[dict[str, Any]] = []
        start = 0
        while max_rows is None or len(rows) < max_rows:
            want = page_size if max_rows is None else min(page_size, max_rows - len(rows))
            response = self._execute(
                lambda start=start, want=want: build_query().range(start, start + want - 1).execute(),
                context=context,
            )
            page = response.data or []
            rows.extend(page)
            if len(page) < want:
                break
            start += len(page)
        return rows if max_rows is None else rows[:max_rows]

    def insert_source_feed_probe_runs(self, rows: list[dict[str, Any]]) -> int:
        if not rows:
            return 0
        prepared: list[dict[str, Any]] = []
        now_iso = datetime.now(UTC).isoformat()
        for row in rows:
            feed_key = str(row.get("feed_key") or "").strip().lower()
            provider = str(row.get("provider") or "").strip().lower()
            if not feed_key or not provider:
                continue
            prepared.append(
                {
                    "feed_key": feed_key,
                    "provider": provider,
                    "run_at": str(row.get("run_at") or now_iso),
                    "http_status": row.get("http_status"),
                    "http_requests": int(row.get("http_requests") or 0),
                    "fetched_rows": int(row.get("fetched_rows") or 0),
                    "persisted_rows": int(row.get("persisted_rows") or 0),
                    "target_rows": int(row.get("target_rows") or 0),
                    "removed_rows": int(row.get("removed_rows") or 0),
                    "location_filtering_supported": bool(row.get("location_filtering_supported", True)),
                    "error_text": str(row.get("error_text") or "") or None,
                }
            )
        if not prepared:
            return 0
        for chunk in self._chunked(prepared):
            self._execute(
                lambda chunk=chunk: self.client.table("source_feed_probe_runs").insert(chunk).execute(),
                context="insert source_feed_probe_runs",
            )
        return len(prepared)

    def fetch_source_feed_probe_runs_since(
        self,
        *,
        since_iso: str,
        feed_keys: list[str] | None = None,
    ) -> list[dict[str, Any]]:
        columns = (
            "feed_key,provider,run_at,http_status,http_requests,fetched_rows,persisted_rows,target_rows,"
            "removed_rows,location_filtering_supported,error_text"
        )
        normalized = [str(key).strip().lower() for key in (feed_keys or []) if str(key).strip()]
        batches: list[list[str] | None] = list(self._in_batches(normalized)) if normalized else [None]
        rows: list[dict[str, Any]] = []
        for batch in batches:

            def build(batch=batch):
                query = self.client.table("source_feed_probe_runs").select(columns).gte("run_at", since_iso)
                if batch:
                    query = query.in_("feed_key", batch)
                return query.order("run_at")

            rows.extend(self._fetch_all_pages(build, context="fetch source_feed_probe_runs since"))
        return rows

    def call_generate_saved_search_alerts(self, *, frequency: str) -> dict[str, Any]:
        payload = {"p_frequency": str(frequency).strip().lower()}
        response = self._execute(
            lambda payload=payload: self.client.rpc("generate_saved_search_alerts", payload).execute(),
            context="rpc generate_saved_search_alerts",
        )
        data = response.data or []
        if isinstance(data, list) and data:
            first = data[0]
            if isinstance(first, dict):
                return first
        return {"processed_searches": 0, "inserted_alerts": 0}

    def upsert_relevance_labels(self, rows: list[dict[str, Any]]) -> int:
        if not rows:
            return 0
        prepared: list[dict[str, Any]] = []
        for row in rows:
            try:
                prepared.append(
                    {
                        "job_id": int(row["job_id"]),
                        "lens": str(row["lens"]).strip().lower(),
                        "label": int(row["label"]),
                        "reviewer_key": str(row["reviewer_key"]).strip(),
                        "rationale": (str(row["rationale"]).strip() if row.get("rationale") else None),
                    }
                )
            except Exception:
                continue
        if not prepared:
            return 0
        for chunk in self._chunked(prepared):
            self._execute(
                lambda chunk=chunk: self.client.table("relevance_labels").upsert(
                    chunk, on_conflict="job_id,lens,reviewer_key"
                ).execute(),
                context="upsert relevance_labels",
            )
        return len(prepared)

    def fetch_relevance_labels(
        self,
        *,
        lens: str | None = None,
    ) -> list[dict[str, Any]]:
        def build():
            query = self.client.table("relevance_labels").select("job_id,lens,label,reviewer_key,rationale,created_at")
            if lens:
                query = query.eq("lens", str(lens).strip().lower())
            return query.order("created_at").order("job_id")

        return self._fetch_all_pages(build, context="fetch relevance_labels", max_rows=100000)
