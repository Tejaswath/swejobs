from __future__ import annotations

import unittest
from typing import Any

from pipeline.ingest import IngestionPipeline
from pipeline.sources.ericsson_liveness import ericsson_invite_id, ericsson_posting_exists


class _Response:
    def __init__(self, status_code: int, payload: Any) -> None:
        self.status_code = status_code
        self._payload = payload

    def json(self) -> Any:
        return self._payload


def _search_returning(*display_ids: str):
    def get(url: str, **_: Any) -> _Response:
        positions = [{"displayJobId": value, "name": "x"} for value in display_ids]
        return _Response(200, {"status": 200, "data": {"positions": positions, "count": len(positions)}})

    return get


class EricssonLivenessTests(unittest.TestCase):
    def test_reads_the_job_id_from_platsbanken_invite_links(self) -> None:
        self.assertEqual(ericsson_invite_id("https://jobs.ericsson.com/job-invite/790944/"), "790944")
        self.assertEqual(ericsson_invite_id("https://jobs.ericsson.com/careers/790944"), "790944")
        self.assertIsNone(ericsson_invite_id("https://careers.arm.com/emerging-talent"))

    def test_posting_exists_only_on_an_exact_id_match(self) -> None:
        self.assertTrue(ericsson_posting_exists("795049", get=_search_returning("795049")))
        # Ericsson's search returns the nearest ID (790044) for a closed one (790944).
        self.assertFalse(ericsson_posting_exists("790944", get=_search_returning("790044")))
        self.assertFalse(ericsson_posting_exists("790944", get=_search_returning()))

    def test_unknown_when_ericsson_cannot_be_checked(self) -> None:
        def broken(url: str, **_: Any) -> _Response:
            raise TimeoutError("slow")

        self.assertIsNone(ericsson_posting_exists("790944", get=broken))
        self.assertIsNone(ericsson_posting_exists("790944", get=lambda url, **_: _Response(500, {})))
        self.assertIsNone(ericsson_posting_exists("790944", get=lambda url, **_: _Response(200, {"oops": 1})))


class _Storage:
    def __init__(self, rows: list[dict[str, Any]]) -> None:
        self.rows = rows
        self.deactivated: list[int] = []
        self.events: list[dict[str, Any]] = []

    def fetch_active_jobs_with_url_like(self, pattern: str, *, limit: int) -> list[dict[str, Any]]:
        return self.rows[:limit]

    def deactivate_jobs(self, job_ids: list[int], *, removed_at: str) -> int:
        self.deactivated.extend(job_ids)
        return len(job_ids)

    def insert_job_events(self, events: list[dict[str, Any]]) -> None:
        self.events.extend(events)


class DeactivateClosedPostingsTests(unittest.TestCase):
    def test_hides_only_postings_confirmed_closed(self) -> None:
        storage = _Storage(
            [
                {"id": 1, "source_url": "https://jobs.ericsson.com/job-invite/790944/", "payload_hash": "a"},
                {"id": 2, "source_url": "https://jobs.ericsson.com/job-invite/795049/", "payload_hash": "b"},
                {"id": 3, "source_url": "https://jobs.ericsson.com/job-invite/111111/", "payload_hash": "c"},
            ]
        )
        answers = {"790944": False, "795049": True, "111111": None}
        pipeline = IngestionPipeline.__new__(IngestionPipeline)
        pipeline.storage = storage

        report = pipeline.deactivate_closed_employer_postings(exists=lambda job_id: answers[job_id])

        self.assertEqual(storage.deactivated, [1])
        self.assertEqual(report["checked"], 3)
        self.assertEqual(report["closed"], 1)
        self.assertEqual(report["unknown"], 1)
        self.assertEqual(len(storage.events), 1)


if __name__ == "__main__":
    unittest.main()
