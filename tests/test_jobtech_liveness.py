"""Platsbanken ads removed before their deadline must leave SweJobs (44 of 186 were gone on 2026-12-15)."""
from __future__ import annotations

import unittest
from typing import Any

from pipeline.jobtech_liveness import check_jobtech_liveness


class FakeStorage:
    def __init__(self, ids: list[int]) -> None:
        self.ids = ids
        self.state: dict[str, str] = {}
        self.deactivated: list[int] = []
        self.events: list[dict] = []

    def get_ingestion_state(self, keys: list[str]) -> dict[str, str]:
        return {key: self.state[key] for key in keys if key in self.state}

    def upsert_ingestion_state(self, values: dict[str, str]) -> None:
        self.state.update(values)

    def fetch_active_jobtech_after(self, *, after_id: int, limit: int) -> list[dict[str, Any]]:
        return [{"id": i, "payload_hash": f"h{i}"} for i in sorted(self.ids) if i > after_id][:limit]

    def deactivate_jobs(self, job_ids: list[int], *, removed_at: str) -> int:
        self.deactivated.extend(job_ids)
        return len(job_ids)

    def insert_job_events(self, events: list[dict]) -> None:
        self.events.extend(events)


class _Response:
    def __init__(self, status: int, body: dict | None = None) -> None:
        self.status_code = status
        self._body = body or {}

    def json(self) -> dict:
        return self._body


def fake_get(statuses: dict[int, Any]):
    calls: list[int] = []

    def get(url: str, **_: Any) -> _Response:
        ad_id = int(url.rstrip("/").split("/")[-1])
        calls.append(ad_id)
        value = statuses.get(ad_id, 200)
        if isinstance(value, Exception):
            raise value
        if value == "removed":
            return _Response(200, {"removed": True})
        return _Response(value, {"removed": False})

    get.calls = calls  # type: ignore[attr-defined]
    return get


class JobTechLivenessTests(unittest.TestCase):
    def test_removed_and_missing_ads_are_taken_down_live_ones_stay(self) -> None:
        storage = FakeStorage([1, 2, 3, 4])
        report = check_jobtech_liveness(storage, batch_size=10, get=fake_get({2: 404, 3: "removed"}))
        self.assertEqual(storage.deactivated, [2, 3])
        self.assertEqual([event["event_type"] for event in storage.events], ["removed", "removed"])
        self.assertEqual(report["checked"], 4)
        self.assertEqual(report["removed"], 2)

    def test_an_ad_that_could_not_be_checked_is_kept(self) -> None:
        storage = FakeStorage([1, 2])
        check_jobtech_liveness(storage, batch_size=10, get=fake_get({1: 500, 2: TimeoutError("slow")}))
        self.assertEqual(storage.deactivated, [])

    def test_batches_rotate_through_every_active_ad(self) -> None:
        storage = FakeStorage([1, 2, 3, 4, 5])
        get = fake_get({})
        check_jobtech_liveness(storage, batch_size=2, get=get)
        check_jobtech_liveness(storage, batch_size=2, get=get)
        check_jobtech_liveness(storage, batch_size=2, get=get)
        check_jobtech_liveness(storage, batch_size=2, get=get)
        self.assertEqual(get.calls, [1, 2, 3, 4, 5, 1, 2, 3])

    def test_stops_when_jobtech_rate_limits(self) -> None:
        storage = FakeStorage([1, 2, 3])
        get = fake_get({1: 429})
        report = check_jobtech_liveness(storage, batch_size=10, get=get)
        self.assertEqual(get.calls, [1])
        self.assertEqual(report["status"], "rate_limited")
        self.assertEqual(storage.deactivated, [])


class WorkerRunsLivenessTests(unittest.TestCase):
    def test_each_worker_cycle_checks_a_batch(self) -> None:
        from unittest import mock

        from pipeline.worker import run_ats_only_cycle
        from tests.test_worker_modes import FakePipeline

        pipeline = FakePipeline()
        pipeline.storage = FakeStorage([7, 8])
        with mock.patch("pipeline.jobtech_liveness.requests.get", fake_get({8: 404})):
            report = run_ats_only_cycle(pipeline, max_rows=20, max_http=3)
        self.assertEqual(report["jobtech_liveness"]["removed"], 1)
        self.assertEqual(pipeline.storage.deactivated, [8])


if __name__ == "__main__":
    unittest.main()
