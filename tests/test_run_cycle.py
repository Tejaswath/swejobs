from __future__ import annotations

import unittest
from types import SimpleNamespace
from unittest import mock

from pipeline import run_cycle as rc


def settings(**overrides):
    base = dict(
        max_db_size_mb=350,
        ats_sync_row_budget=2000,
        ats_sync_http_budget=100,
        jobtech_topup_enabled=True,
        jobtech_topup_limit=100,
        jobtech_topup_interval_cycles=1,
        jobtech_topup_since_days=21,
        jobtech_topup_max_age_days=21,
    )
    base.update(overrides)
    return SimpleNamespace(**base)


class FakeStorage:
    def __init__(self, *, db_bytes=40 * 1024 * 1024, migrated=True):
        self.db_bytes = db_bytes
        self.migrated = migrated
        self.retention_calls = 0

    def db_size_report(self):
        if not self.migrated:
            return None
        return {"database_bytes": self.db_bytes, "tables": [{"table": "jobs", "bytes": 4 * 1024 * 1024}]}

    def run_retention(self):
        self.retention_calls += 1
        return {"job_events": 3} if self.migrated else None


class FakePipeline:
    def __init__(self, storage):
        self.storage = storage
        self.expired = 0

    def maybe_expire_jobs_past_deadline(self):
        self.expired += 1
        return {"expired_rows": 2}


def cycle_report(feed_statuses, **extra):
    report = {
        "deadline_expiry": {"expired_rows": 1},
        "company_feeds": {
            "feed_results": [{"feed_key": f"f{i}", "status": status, "http_status": 404 if status == "error" else 200}
                             for i, status in enumerate(feed_statuses)],
            "processed_rows": 10,
            "written_rows": 2,
            "auto_disabled_count": 0,
        },
        "jobtech_topup": {"status": "applied", "fetched": 5, "written_rows": 1},
    }
    report.update(extra)
    return report


class RunCycleTests(unittest.TestCase):
    def test_green_run_with_one_dead_feed_exits_zero(self):
        storage = FakeStorage()
        with mock.patch.object(rc, "run_ats_only_cycle", return_value=cycle_report(["ok", "error", "skipped_auto_disabled"])):
            report, code = rc.run_cycle(FakePipeline(storage), settings())
        self.assertEqual(code, rc.EXIT_OK)
        self.assertEqual(report["feeds"]["attempted"], 2)
        self.assertEqual(len(report["feeds"]["failed"]), 1)
        self.assertEqual(report["jobtech"]["written"], 1)
        self.assertEqual(storage.retention_calls, 1)
        self.assertIn("Failed feeds", rc.render_summary(report))

    def test_over_size_guard_skips_ingestion_but_still_expires_and_retains(self):
        storage = FakeStorage(db_bytes=400 * 1024 * 1024)
        pipeline = FakePipeline(storage)
        with mock.patch.object(rc, "run_ats_only_cycle") as cycle:
            report, code = rc.run_cycle(pipeline, settings())
        cycle.assert_not_called()
        self.assertEqual(code, rc.EXIT_OVER_SIZE)
        self.assertEqual(pipeline.expired, 1)
        self.assertEqual(storage.retention_calls, 1)
        self.assertTrue(any("guard" in problem for problem in report["problems"]))

    def test_crashed_step_fails_the_run(self):
        with mock.patch.object(rc, "run_ats_only_cycle", return_value=cycle_report(["ok"], company_feeds_error="boom")):
            _, code = rc.run_cycle(FakePipeline(FakeStorage()), settings())
        self.assertEqual(code, rc.EXIT_FAILED)

    def test_all_feeds_failing_fails_the_run(self):
        with mock.patch.object(rc, "run_ats_only_cycle", return_value=cycle_report(["error", "http_error"])):
            _, code = rc.run_cycle(FakePipeline(FakeStorage()), settings())
        self.assertEqual(code, rc.EXIT_FAILED)

    def test_runs_before_migration_is_applied(self):
        storage = FakeStorage(migrated=False)
        with mock.patch.object(rc, "run_ats_only_cycle", return_value=cycle_report(["ok"])):
            report, code = rc.run_cycle(FakePipeline(storage), settings())
        self.assertEqual(code, rc.EXIT_OK)
        self.assertIsNone(report["db_mb_before"])
        self.assertTrue(any("migration" in problem for problem in report["problems"]))


if __name__ == "__main__":
    unittest.main()
