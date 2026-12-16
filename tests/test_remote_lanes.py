"""Himalayas (remote from Sweden) and HN Who-is-hiring lanes in the pipeline."""
from __future__ import annotations

import unittest
from typing import Any
from unittest import mock

from pipeline.ingest import IngestionPipeline
from pipeline.sources import himalayas, hn_hiring


def _pipeline() -> IngestionPipeline:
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
    pipeline.persisted = []  # type: ignore[attr-defined]
    pipeline._persist_changed = lambda *, jobs, tags_by_job_id: pipeline.persisted.extend(jobs) or len(jobs)  # type: ignore[method-assign]
    return pipeline


def _himalayas(title: str, company: str = "Acme", pub: int = 1797000000, description: str = "<p>Build APIs in Python.</p>") -> dict[str, Any]:
    slug = title.lower().replace(" ", "-")
    return {
        "title": title, "companyName": company, "employmentType": "Full Time", "seniority": ["Mid-level"],
        "locationRestrictions": ["Sweden"], "description": description, "pubDate": pub,
        "applicationLink": f"https://himalayas.app/companies/{company.lower()}/jobs/{slug}",
    }


class HimalayasLaneTests(unittest.TestCase):
    def test_keeps_software_roles_drops_senior_and_flags_the_remote_employer(self) -> None:
        rows = [himalayas.ad_to_row(ad) for ad in (
            _himalayas("Backend Engineer"),
            _himalayas("Senior Backend Engineer", company="Other"),
            _himalayas("Account Executive", company="Third"),
        )]
        fake = himalayas.HimalayasResult(rows=[row for row in rows if row], http_requests=7)
        pipeline = _pipeline()
        with mock.patch("pipeline.ingest.fetch_himalayas_jobs", return_value=fake):
            report = pipeline.run_himalayas_once(max_keep=40)
        self.assertEqual([job["headline"] for job in pipeline.persisted], ["Backend Engineer"])  # type: ignore[attr-defined]
        self.assertIn("check:remote_employer", pipeline.persisted[0]["reason_codes"])  # type: ignore[attr-defined]
        self.assertEqual(report["written"], 1)
        self.assertEqual(report["http_requests"], 7)

    def test_keeps_at_most_max_keep_newest_first(self) -> None:
        rows = [himalayas.ad_to_row(_himalayas(f"Backend Engineer {i}", company=f"C{i}", pub=1797000000 + i)) for i in range(4)]
        fake = himalayas.HimalayasResult(rows=[row for row in rows if row], http_requests=1)
        pipeline = _pipeline()
        with mock.patch("pipeline.ingest.fetch_himalayas_jobs", return_value=fake):
            pipeline.run_himalayas_once(max_keep=2)
        self.assertEqual([job["headline"] for job in pipeline.persisted], ["Backend Engineer 3", "Backend Engineer 2"])  # type: ignore[attr-defined]


class HnLaneTests(unittest.TestCase):
    def test_nordic_post_is_kept_without_the_remote_flag(self) -> None:
        rows = [hn_hiring.post_to_row(post) for post in (
            {"id": 1, "created_at": "2026-12-01T17:00:00Z",
             "text": "Pango.ai | Founding Engineer (Full-stack) | Stockholm, Sweden | Full-time<p>Python and React.</p>"},
            {"id": 2, "created_at": "2026-12-01T17:05:00Z",
             "text": "Mastra | AI Engineer | REMOTE (EMEA) | Full-time<p>TypeScript agents and LLM tooling.</p>"},
        )]
        fake = hn_hiring.HnResult(rows=[row for row in rows if row], http_requests=2, thread_id="50716606")
        pipeline = _pipeline()
        with mock.patch("pipeline.ingest.fetch_hn_hiring_jobs", return_value=fake):
            report = pipeline.run_hn_hiring_once(max_keep=40)
        kept = {job["employer_name"]: job for job in pipeline.persisted}  # type: ignore[attr-defined]
        self.assertEqual(set(kept), {"Pango.ai", "Mastra"})
        self.assertNotIn("check:remote_employer", kept["Pango.ai"]["reason_codes"])
        self.assertIn("check:remote_employer", kept["Mastra"]["reason_codes"])
        self.assertEqual(report["thread_id"], "50716606")


if __name__ == "__main__":
    unittest.main()
