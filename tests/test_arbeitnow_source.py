"""Arbeitnow visa-sponsorship lane: one page per run, strict filter, at most 20 kept."""
from __future__ import annotations

import unittest
from typing import Any
from unittest import mock

from pipeline.sources import arbeitnow


def _ad(slug: str, title: str, location: str = "Berlin", created: int = 1796800000, **extra: Any) -> dict[str, Any]:
    ad = {
        "slug": slug,
        "company_name": "Acme GmbH",
        "title": title,
        "description": "<p>Junior role. We sponsor your visa. Python, Kubernetes.</p>",
        "remote": False,
        "url": f"https://www.arbeitnow.com/jobs/companies/acme/{slug}",
        "tags": ["Software Development"],
        "job_types": ["fulltime permanent"],
        "location": location,
        "created_at": created,
    }
    ad.update(extra)
    return ad


class _Response:
    def __init__(self, payload: Any, status: int = 200) -> None:
        self._payload = payload
        self.status_code = status

    def json(self) -> Any:
        return self._payload

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            raise RuntimeError(f"http {self.status_code}")


class ArbeitnowSourceTests(unittest.TestCase):
    def test_row_links_back_to_arbeitnow_and_reads_the_location(self) -> None:
        row = arbeitnow.ad_to_row(_ad("junior-backend-1", "Junior Backend Engineer", location="Munich, Germany"))
        assert row is not None
        self.assertEqual(row["id"], "arbeitnow:junior-backend-1")
        self.assertTrue(row["source_url"].startswith("https://www.arbeitnow.com/"))
        self.assertEqual(row["source_kind"], "public_board")
        self.assertEqual(row["employer_name"], "Acme GmbH")
        self.assertEqual(row["workplace_address"]["municipality"], "Munich, Germany")
        self.assertTrue(row["publication_date"].startswith("2026-"))
        self.assertNotIn("<p>", row["description"])

    def test_fetch_reads_one_page_with_the_visa_filter(self) -> None:
        calls: list[tuple[str, dict]] = []

        def get(url: str, params: dict | None = None, timeout: int = 0, headers: dict | None = None) -> _Response:
            calls.append((url, dict(params or {})))
            return _Response({"data": [_ad("a", "Junior Developer"), {"bad": 1}]})

        result = arbeitnow.fetch_arbeitnow_jobs(get=get)
        self.assertIsNone(result.error)
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0][1], {"visa_sponsorship": "true"})
        self.assertEqual([row["headline"] for row in result.rows], ["Junior Developer"])

    def test_fetch_failure_is_reported(self) -> None:
        result = arbeitnow.fetch_arbeitnow_jobs(get=lambda *a, **k: _Response({}, status=503))
        self.assertTrue(result.error)
        self.assertEqual(result.rows, [])


class ArbeitnowPipelineTests(unittest.TestCase):
    def _pipeline(self):
        from pipeline.ingest import IngestionPipeline
        from tests.test_junior_first import _profile

        class Storage:
            def fetch_jobs_by_source_urls(self, urls: list[str]) -> dict[str, Any]:
                return {}

        pipeline = IngestionPipeline.__new__(IngestionPipeline)
        pipeline.profile = _profile()
        pipeline.store_raw_json = False
        pipeline.request_timeout_seconds = 5
        pipeline.storage = Storage()
        pipeline._feed_filter_cache = {}
        pipeline.persisted = []
        pipeline._persist_changed = lambda *, jobs, tags_by_job_id: pipeline.persisted.extend(jobs) or len(jobs)
        return pipeline

    def test_keeps_only_strict_early_career_roles_and_marks_them_sponsors(self) -> None:
        rows = [
            arbeitnow.ad_to_row(_ad("a", "Junior Software Engineer")),
            arbeitnow.ad_to_row(_ad("b", "Senior Software Engineer")),
            arbeitnow.ad_to_row(_ad("c", "Software Engineer", description="<p>Build our platform in Python.</p>")),  # doesn't say junior: dropped abroad
            arbeitnow.ad_to_row(_ad("d", "Sales Manager")),
        ]
        fake = arbeitnow.ArbeitnowResult(rows=[row for row in rows if row], http_requests=1)
        pipeline = self._pipeline()
        with mock.patch("pipeline.ingest.fetch_arbeitnow_jobs", return_value=fake):
            report = pipeline.run_arbeitnow_once(max_keep=20)
        self.assertEqual([job["headline"] for job in pipeline.persisted], ["Junior Software Engineer"])
        self.assertIn("visa:sponsor", pipeline.persisted[0]["reason_codes"])
        self.assertIn("country:XX", pipeline.persisted[0]["reason_codes"])
        self.assertEqual(report["written"], 1)

    def test_keeps_at_most_max_keep_newest_first(self) -> None:
        rows = [arbeitnow.ad_to_row(_ad(f"j{i}", f"Junior Developer {i}", created=1796800000 + i)) for i in range(5)]
        fake = arbeitnow.ArbeitnowResult(rows=[row for row in rows if row], http_requests=1)
        pipeline = self._pipeline()
        with mock.patch("pipeline.ingest.fetch_arbeitnow_jobs", return_value=fake):
            pipeline.run_arbeitnow_once(max_keep=2)
        self.assertEqual([job["headline"] for job in pipeline.persisted], ["Junior Developer 4", "Junior Developer 3"])


if __name__ == "__main__":
    unittest.main()


class PublicBoardExpiryTests(unittest.TestCase):
    def test_undated_public_board_jobs_expire_like_jobtech(self) -> None:
        from pipeline.storage import SupabaseStorage

        filters: list[tuple[str, Any]] = []

        class Query:
            def __getattr__(self, name):
                def call(*args):
                    filters.append((name, args))
                    return self

                return call

            def execute(self):
                return type("R", (), {"data": []})()

        storage = SupabaseStorage.__new__(SupabaseStorage)
        storage.client = type("C", (), {"table": lambda self, name: Query()})()
        storage.fetch_active_jobtech_no_deadline_before(published_before="2026-11-01T00:00:00+00:00")
        self.assertIn(("in_", ("source_kind", ["jobtech", "public_board"])), filters)
