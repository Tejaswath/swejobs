"""Jobs that have closed at the source must leave SweJobs (owner hit an expired AFRY ad on 2026-12-15)."""
from __future__ import annotations

import os
import tempfile
import textwrap
import unittest
from typing import Any

from pipeline.sources.base import FeedFetchResult
from tests.test_company_feed_reconciliation import FakeStorage, StaticFeedPipeline


def _config(enabled: bool = True) -> str:
    handle = tempfile.NamedTemporaryFile("w", suffix=".yaml", delete=False)
    handle.write(textwrap.dedent(f"""
        feeds:
          - feed_key: afry_smartrecruiters
            display_name: AFRY
            provider: smartrecruiters
            slug_or_url: afry
            company_canonical: afry
            enabled: {"true" if enabled else "false"}
            priority: 10
            location_filters: [Sweden]
            keywords_any: [engineer]
    """))
    handle.close()
    return handle.name


def _active(*urls: str) -> list[dict[str, Any]]:
    return [{"id": index + 1, "source_url": url} for index, url in enumerate(urls)]


class ListingCompleteTests(unittest.TestCase):
    def _run(self, fetch_result: FeedFetchResult, *, enabled: bool = True) -> tuple[dict, FakeStorage]:
        path = _config(enabled)
        self.addCleanup(lambda: os.unlink(path))
        storage = FakeStorage()
        storage.active_rows = _active("https://x/keep", "https://x/expired")
        pipeline = StaticFeedPipeline(
            storage=storage, config_path=path, fetch_result=fetch_result,
            prepared_jobs=[{"id": 9, "source_url": "https://x/keep", "is_target_role": True}],
        )
        return pipeline.run_company_feeds_once(max_rows=40, max_http=3), storage

    def test_feed_that_read_its_whole_listing_is_cleaned_up_even_at_the_http_cap(self) -> None:
        # AFRY: 252 postings = 3 pages = exactly PER_FEED_HTTP_CAP requests, last page short.
        result, storage = self._run(FeedFetchResult(rows=[{"id": "a"}], http_requests=3, http_status=200, listing_complete=True))
        self.assertEqual(result["feed_results"][0]["reconciliation_status"], "ok")
        self.assertEqual(storage.deactivated_calls[0][0], [2])

    def test_feed_cut_off_at_the_http_cap_is_still_not_cleaned_up(self) -> None:
        result, storage = self._run(FeedFetchResult(rows=[{"id": "a"}], http_requests=3, http_status=200))
        self.assertEqual(result["feed_results"][0]["reconciliation_status"], "skipped_row_cap_or_error")
        self.assertEqual(storage.deactivated_calls, [])

    def test_feed_over_the_row_cap_is_cleaned_up_against_every_matching_url(self) -> None:
        # Nebius: 165 matching jobs, 150 kept; jobs past the cap must not be removed, expired ones must.
        path = _config()
        self.addCleanup(lambda: os.unlink(path))
        storage = FakeStorage()
        storage.active_rows = _active("https://x/keep", "https://x/past-the-cap", "https://x/expired")
        pipeline = StaticFeedPipeline(
            storage=storage, config_path=path,
            fetch_result=FeedFetchResult(
                rows=[{"id": "a"}], http_requests=1, http_status=200, matching_rows_before_limit=2,
                matching_urls=frozenset({"https://x/keep", "https://x/past-the-cap"}),
            ),
            prepared_jobs=[{"id": 9, "source_url": "https://x/keep", "is_target_role": True}],
        )
        pipeline.run_company_feeds_once(max_rows=1, max_http=3)
        self.assertEqual(storage.deactivated_calls[0][0], [3])

    def test_disabled_feed_takes_its_jobs_down(self) -> None:
        path = _config(enabled=False)
        self.addCleanup(lambda: os.unlink(path))
        storage = FakeStorage()
        storage.active_rows = _active("https://x/a", "https://x/b")
        pipeline = StaticFeedPipeline(
            storage=storage, config_path=path,
            fetch_result=FeedFetchResult(rows=[], http_requests=1, http_status=200),
        )
        result = pipeline.run_company_feeds_once(max_rows=40, max_http=3)
        self.assertEqual(storage.deactivated_calls[0][0], [1, 2])
        self.assertEqual(result["disabled_feed_jobs_removed"], 2)


class DisabledFeedSharedSourceTests(unittest.TestCase):
    def test_disabled_feed_leaves_jobs_of_an_enabled_feed_on_the_same_board(self) -> None:
        handle = tempfile.NamedTemporaryFile("w", suffix=".yaml", delete=False)
        handle.write(textwrap.dedent("""
            feeds:
              - {feed_key: betsson_greenhouse, provider: greenhouse, slug_or_url: betsson, company_canonical: betsson,
                 enabled: false, priority: 10, location_filters: [Sweden], keywords_any: [engineer]}
              - {feed_key: betsson_greenhouse_v2, provider: greenhouse, slug_or_url: betssongroup, company_canonical: betsson,
                 enabled: true, priority: 11, location_filters: [Sweden], keywords_any: [engineer]}
        """))
        handle.close()
        self.addCleanup(lambda: os.unlink(handle.name))
        storage = FakeStorage()
        storage.active_rows = _active("https://x/a")
        pipeline = StaticFeedPipeline(
            storage=storage, config_path=handle.name,
            fetch_result=FeedFetchResult(rows=[], http_requests=1, http_status=500, error="http_500"),
        )
        result = pipeline.run_company_feeds_once(max_rows=40, max_http=3)
        self.assertEqual(result["disabled_feed_jobs_removed"], 0)
        self.assertEqual(storage.deactivated_calls, [])
        self.assertEqual(storage.state["feed:betsson_greenhouse:disabled_cleared"], "true")


class SmartRecruitersListingTests(unittest.TestCase):
    def test_short_last_page_marks_the_listing_complete(self) -> None:
        from unittest import mock

        from pipeline.sources import smartrecruiters
        from pipeline.sources.base import CompanyFeed

        pages = [100, 100, 52]

        def fake_request(feed, *, timeout_seconds, limit, offset):
            size = pages[offset // 100]
            content = [{"id": f"{offset + i}", "ref": "r", "name": "Software Engineer",
                        "location": {"city": "Stockholm", "country": "se"}} for i in range(size)]
            return {"content": content, "totalFound": 252}, 200, "https://api"

        feed = CompanyFeed("afry_smartrecruiters", "smartrecruiters", "afry", "afry", "AFRY", True, 10, ("Sweden",), ("engineer",))
        with mock.patch.object(smartrecruiters, "_request_smartrecruiters_json", fake_request):
            result = smartrecruiters.fetch_smartrecruiters_jobs(feed, timeout_seconds=5, max_rows=1000, max_http=3)
        self.assertEqual(result.http_requests, 3)
        self.assertTrue(result.listing_complete)


if __name__ == "__main__":
    unittest.main()
