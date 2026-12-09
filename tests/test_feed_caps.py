from __future__ import annotations

import os
import tempfile
import textwrap
import unittest

from pipeline.ingest import PER_FEED_HTTP_CAP, PER_FEED_ROW_CAP, WORKDAY_FEED_HTTP_CAP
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


if __name__ == "__main__":
    unittest.main()
