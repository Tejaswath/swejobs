from __future__ import annotations

import os
import tempfile
import textwrap
import unittest
from datetime import datetime, timedelta
from itertools import count
from unittest.mock import patch

from pipeline.ingest import FEED_TIME_BUDGET_SECONDS, PER_FEED_HTTP_CAP, PER_FEED_ROW_CAP, WORKDAY_FEED_HTTP_CAP
from pipeline.sources.base import CompanyFeed, FeedFetchResult
from tests.test_company_feed_reconciliation import FakeStorage, StaticFeedPipeline


def _config(feeds: list[tuple[str, str]]) -> str:
    entries = "".join(
        textwrap.dedent(
            f"""
              - feed_key: {key}
                display_name: {key}
                provider: {provider}
                slug_or_url: {key}
                company_canonical: {key}
                enabled: true
                priority: 10
                location_filters:
                  - Sweden
                keywords_any:
                  - engineer
            """
        )
        for key, provider in feeds
    )
    handle = tempfile.NamedTemporaryFile("w", suffix=".yaml", delete=False)
    handle.write('updated_at: "2026-12-09"\nfeeds:' + entries.replace("\n  -", "\n  -"))
    handle.close()
    return handle.name


class RecordingPipeline(StaticFeedPipeline):
    def __init__(self, *, http_per_call: int, **kwargs) -> None:
        super().__init__(**kwargs)
        self.calls: list[tuple[str, int, int]] = []
        self._http_per_call = http_per_call

    def _fetch_company_feed(self, feed: CompanyFeed, *, max_rows: int, max_http: int):
        self.calls.append((feed.feed_key, max_rows, max_http))
        return FeedFetchResult(rows=[], http_requests=min(self._http_per_call, max_http), http_status=200)


class FeedCapTests(unittest.TestCase):
    def _run(self, feeds, *, max_rows=2000, max_http=100, http_per_call=1, active_rows=None):
        path = _config(feeds)
        self.addCleanup(lambda: os.unlink(path))
        storage = FakeStorage()
        storage.active_rows = active_rows or []
        pipeline = RecordingPipeline(
            storage=storage,
            config_path=path,
            fetch_result=FeedFetchResult(rows=[], http_requests=1, http_status=200),
            http_per_call=http_per_call,
        )
        report = pipeline.run_company_feeds_once(max_rows=max_rows, max_http=max_http)
        return pipeline, storage, report

    def test_one_feed_cannot_spend_the_whole_run_budget(self) -> None:
        pipeline, _, _ = self._run([("a_lever", "lever"), ("saab_workday", "workday")])
        self.assertEqual(pipeline.calls[0], ("a_lever", PER_FEED_ROW_CAP, PER_FEED_HTTP_CAP))
        self.assertEqual(pipeline.calls[1], ("saab_workday", PER_FEED_ROW_CAP, WORKDAY_FEED_HTTP_CAP))

    def test_feeds_left_when_the_budget_runs_out_are_reported_not_silently_dropped(self) -> None:
        _, _, report = self._run([("a_lever", "lever"), ("b_lever", "lever")], max_http=1)
        statuses = {row["feed_key"]: row.get("status") for row in report["feed_results"]}
        self.assertEqual(statuses.get("b_lever"), "skipped_budget")

    def test_a_feed_that_used_its_whole_http_cap_is_not_reconciled(self) -> None:
        # Pages beyond the cap were never read, so their jobs must not be marked removed.
        _, storage, report = self._run(
            [("saab_workday", "workday")],
            http_per_call=WORKDAY_FEED_HTTP_CAP,
            active_rows=[{"id": 1, "source_url": "https://x/1", "raw_json": {"headline": "A"}}],
        )
        self.assertEqual(storage.deactivated_calls, [])
        self.assertEqual(report["feed_results"][0]["reconciliation_status"], "skipped_row_cap_or_error")


class FeedCursorTests(unittest.TestCase):
    """Each cycle resumes after the last feed it actually fetched, so feeds the budget
    could not reach this run go first next run (live run 2026-12-15 skipped the same 25)."""

    def test_feeds_skipped_for_budget_run_first_next_cycle(self) -> None:
        keys = ["a_lever", "b_lever", "c_lever", "d_lever"]
        path = _config([(key, "lever") for key in keys])
        self.addCleanup(lambda: os.unlink(path))
        storage = FakeStorage()
        pipeline = RecordingPipeline(
            storage=storage,
            config_path=path,
            fetch_result=FeedFetchResult(rows=[], http_requests=1, http_status=200),
            http_per_call=1,
        )
        pipeline.feed_row_budget = 2000
        pipeline.feed_http_budget = 2
        pipeline.run_company_feed_cycle()
        first = [call[0] for call in pipeline.calls]
        pipeline.calls.clear()
        pipeline.run_company_feed_cycle()
        second = [call[0] for call in pipeline.calls]
        self.assertEqual(first, ["a_lever", "b_lever"])
        self.assertEqual(second, ["c_lever", "d_lever"])

    def test_slow_boards_cannot_use_up_the_whole_run(self) -> None:
        # Live run 2027-01-01 09:05: four boards that never answered took ten minutes and the run was killed.
        clock = [0.0]
        path = _config([(key, "lever") for key in ("a_lever", "b_lever", "c_lever")])
        self.addCleanup(lambda: os.unlink(path))
        pipeline = RecordingPipeline(
            storage=FakeStorage(), config_path=path, fetch_result=FeedFetchResult(rows=[], http_requests=1, http_status=200), http_per_call=1
        )
        fetch = pipeline._fetch_company_feed

        def slow_fetch(feed, **kwargs):
            clock[0] += FEED_TIME_BUDGET_SECONDS * 0.6
            return fetch(feed, **kwargs)

        pipeline._fetch_company_feed = slow_fetch
        pipeline.feed_row_budget = 2000
        pipeline.feed_http_budget = 99
        with patch("pipeline.ingest.time.monotonic", lambda: clock[0]):
            report = pipeline.run_company_feed_cycle()
            self.assertEqual([call[0] for call in pipeline.calls], ["a_lever", "b_lever"])
            self.assertEqual(report["feed_results"][-1]["status"], "skipped_budget")
            pipeline.calls.clear()
            pipeline.run_company_feed_cycle()
            self.assertEqual(pipeline.calls[0][0], "c_lever")

    def test_production_worker_resumes_with_its_own_budget(self) -> None:
        # The GitHub Actions worker passes ATS_SYNC_HTTP_BUDGET itself; it must still use the cursor
        # (live runs on 2026-12-15 restarted from the top and never reached the last 95 feeds).
        from pipeline.worker import run_ats_only_cycle

        keys = ["a_lever", "b_lever", "c_lever", "d_lever"]
        path = _config([(key, "lever") for key in keys])
        self.addCleanup(lambda: os.unlink(path))
        pipeline = RecordingPipeline(
            storage=FakeStorage(),
            config_path=path,
            fetch_result=FeedFetchResult(rows=[], http_requests=1, http_status=200),
            http_per_call=1,
        )
        pipeline.feed_http_budget = 99  # the worker's own budget must win
        pipeline.over_storage_budget = lambda: False  # type: ignore[method-assign]
        pipeline.maybe_expire_jobs_past_deadline = lambda: {}  # type: ignore[method-assign]
        run_ats_only_cycle(pipeline, max_rows=2000, max_http=2)
        first = [call[0] for call in pipeline.calls]
        pipeline.calls.clear()
        run_ats_only_cycle(pipeline, max_rows=2000, max_http=2)
        second = [call[0] for call in pipeline.calls]
        self.assertEqual(first, ["a_lever", "b_lever"])
        self.assertEqual(second, ["c_lever", "d_lever"])


if __name__ == "__main__":
    unittest.main()


class WorkdayRotationTests(unittest.TestCase):
    """Cloudflare lets a cloud runner make only a few quick Workday calls, so only a few
    Workday feeds run per cycle: the ones that went longest without a success."""

    def _pipeline(self, feeds, *, state=None, fetch_result=None):
        path = _config(feeds)
        self.addCleanup(lambda: os.unlink(path))
        storage = FakeStorage()
        storage.state.update(state or {})
        pipeline = RecordingPipeline(
            storage=storage,
            config_path=path,
            fetch_result=FeedFetchResult(rows=[], http_requests=1, http_status=200),
            http_per_call=1,
        )
        if fetch_result is not None:
            pipeline._fetch_company_feed = lambda feed, *, max_rows, max_http: (pipeline.calls.append((feed.feed_key, max_rows, max_http)) or fetch_result)
        return pipeline, storage

    def test_only_the_least_recently_tried_workday_feeds_run_each_cycle(self) -> None:
        from pipeline.ingest import WORKDAY_FEEDS_PER_RUN

        keys = [f"w{n}_workday" for n in range(WORKDAY_FEEDS_PER_RUN + 2)]
        state = {f"feed:{key}:last_attempt_at": f"2026-12-0{n + 1}T00:00:00+00:00" for n, key in enumerate(keys)}
        state[f"feed:{keys[-1]}:last_attempt_at"] = "2026-11-01T00:00:00+00:00"  # tried longest ago
        pipeline, _ = self._pipeline([("a_lever", "lever")] + [(key, "workday") for key in keys], state=state)
        report = pipeline.run_company_feeds_once(max_rows=2000, max_http=100)
        ran = [call[0] for call in pipeline.calls if call[0].endswith("_workday")]
        self.assertEqual(len(ran), WORKDAY_FEEDS_PER_RUN)
        self.assertEqual(ran[0], keys[-1])
        self.assertIn("a_lever", [call[0] for call in pipeline.calls])
        statuses = {row["feed_key"]: row["status"] for row in report["feed_results"]}
        self.assertEqual(sum(1 for status in statuses.values() if status == "skipped_workday_rotation"), 2)

    def test_a_feed_never_tried_goes_first(self) -> None:
        others = [f"b{n}_workday" for n in range(3)]
        state = {f"feed:{key}:last_attempt_at": "2026-12-01T00:00:00+00:00" for key in ["a_old_workday", *others]}
        feeds = [("a_old_workday", "workday"), *[(key, "workday") for key in others], ("z_new_workday", "workday")]
        pipeline, _ = self._pipeline(feeds, state=state)
        pipeline.run_company_feeds_once(max_rows=2000, max_http=100)
        self.assertEqual(pipeline.calls[0][0], "z_new_workday")

    def test_each_feed_in_a_group_gets_to_go_first(self) -> None:
        # 29 Dec 2026 to 1 Jan 2027: the order never changed and the first feed used up the allowance,
        # so Axis, Accenture and Sandvik failed every time.
        from pipeline.ingest import WORKDAY_FEEDS_PER_RUN

        keys = [f"w{n}_workday" for n in range(WORKDAY_FEEDS_PER_RUN * 2)]
        pipeline, _ = self._pipeline([(key, "workday") for key in keys])
        went_first = set()
        ticks = count()

        class Clock(datetime):
            @classmethod
            def now(cls, tz=None):  # every reading is a second later: two fast runs must not share a timestamp
                return datetime(2027, 1, 1, tzinfo=tz) + timedelta(seconds=next(ticks))

        with patch("pipeline.ingest.datetime", Clock):
            for _ in range(WORKDAY_FEEDS_PER_RUN * 2):
                pipeline.calls.clear()
                pipeline.run_company_feeds_once(max_rows=2000, max_http=100)
                went_first.add(pipeline.calls[0][0])
        self.assertEqual(went_first, set(keys))

    def test_rate_limited_feeds_do_not_hog_the_rotation(self) -> None:
        # Live run 2026-12-09: ordering by last success kept retrying the same three
        # throttled feeds every run, so the other Workday feeds never got a turn.
        from pipeline.ingest import WORKDAY_FEEDS_PER_RUN

        keys = [f"w{n}_workday" for n in range(WORKDAY_FEEDS_PER_RUN * 2)]
        limited = FeedFetchResult(rows=[], http_requests=1, http_status=None, error="Transient Workday status 429")
        pipeline, _ = self._pipeline([(key, "workday") for key in keys], fetch_result=limited)
        pipeline.run_company_feeds_once(max_rows=2000, max_http=100)
        first = [call[0] for call in pipeline.calls]
        pipeline.calls.clear()
        pipeline.run_company_feeds_once(max_rows=2000, max_http=100)
        second = [call[0] for call in pipeline.calls]
        self.assertEqual(len(first), WORKDAY_FEEDS_PER_RUN)
        self.assertEqual(sorted(first + second), sorted(keys))

    def test_rate_limiting_does_not_count_toward_auto_disable(self) -> None:
        limited = FeedFetchResult(rows=[], http_requests=1, http_status=None, error="Transient Workday status 429 for w_workday")
        pipeline, storage = self._pipeline([("w_workday", "workday")], state={"feed:w_workday:consecutive_miss_count": "9"}, fetch_result=limited)
        report = pipeline.run_company_feeds_once(max_rows=2000, max_http=100)
        self.assertEqual(storage.state["feed:w_workday:consecutive_miss_count"], "9")
        self.assertNotEqual(storage.state.get("feed:w_workday:auto_disabled"), "true")
        self.assertEqual(report["feed_results"][0]["status"], "rate_limited")
