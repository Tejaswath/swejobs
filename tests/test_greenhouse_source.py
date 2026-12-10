"""Greenhouse's updated_at moves on every edit; the posting date is first_published (Dec 2026: edited ads showed as "now")."""
from __future__ import annotations

import unittest
from typing import Any
from unittest import mock

from pipeline.sources import greenhouse
from pipeline.sources.base import CompanyFeed


def _feed() -> CompanyFeed:
    return CompanyFeed(
        feed_key="databricks_greenhouse",
        provider="greenhouse",
        slug_or_url="databricks",
        company_canonical="databricks",
        display_name="Databricks",
        enabled=True,
        priority=30,
        location_filters=(),
        keywords_any=(),
    )


def _job(job_id: int, **dates: Any) -> dict[str, Any]:
    return {
        "id": job_id,
        "title": "Software Engineer",
        "location": {"name": "Stockholm, Sweden"},
        "content": "Build things.",
        "absolute_url": f"https://boards.greenhouse.io/databricks/jobs/{job_id}",
        **dates,
    }


class GreenhousePostedDateTests(unittest.TestCase):
    def _rows(self, *jobs: dict[str, Any]) -> list[dict[str, Any]]:
        with mock.patch.object(greenhouse, "_request_greenhouse_json", return_value=({"jobs": list(jobs)}, 200, "x")):
            return greenhouse.fetch_greenhouse_jobs(_feed(), timeout_seconds=5, max_rows=10).rows

    def test_posting_date_is_first_published_not_last_edit(self) -> None:
        rows = self._rows(_job(1, updated_at="2026-12-10T09:00:00-05:00", first_published="2026-09-16T09:11:57-04:00"))
        self.assertEqual(rows[0]["publication_date"], "2026-09-16T09:11:57-04:00")
        self.assertEqual(rows[0]["updated_at"], "2026-12-10T09:00:00-05:00")

    def test_older_boards_without_first_published_fall_back(self) -> None:
        rows = self._rows(_job(2, updated_at="2026-12-10T09:00:00-05:00", created_at="2026-11-01T08:00:00Z"), _job(3, updated_at="2026-12-10T09:00:00-05:00"))
        self.assertEqual(rows[0]["publication_date"], "2026-11-01T08:00:00Z")
        self.assertEqual(rows[1]["publication_date"], "2026-12-10T09:00:00-05:00")


if __name__ == "__main__":
    unittest.main()
