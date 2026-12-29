"""Feed and matching gaps found on 2026-12-29."""
from __future__ import annotations

import os
import unittest
from types import SimpleNamespace
from unittest import mock

from pipeline.normalize import extract_tags
from pipeline.sources import jobs2web, simple_boards
from pipeline.sources.base import CompanyFeed, FeedFetchResult, country_code_for_job, load_company_feeds
from tests.test_company_feed_reconciliation import FakeStorage
from tests.test_feed_caps import RecordingPipeline, _config

FEEDS = "pipeline/config/company_feeds.yaml"


class SkillTagTests(unittest.TestCase):
    def tags(self, text: str) -> set[str]:
        return set(extract_tags({}, "", text))

    def test_core_languages_and_frameworks(self) -> None:
        self.assertLessEqual({"c#", ".net", "c++", "go", "rust"}, self.tags("Strong C#, .NET and C/C++. Go, Rust are a plus."))
        self.assertLessEqual({"langgraph", "fastapi", "postgresql", "node.js"}, self.tags("LangGraph, FastAPI, Postgres, NodeJS"))

    def test_everyday_words_are_not_skills(self) -> None:
        text = "Go the extra mile! You will go far, react quickly in spring, and rust never sleeps. A swift reply from acme.net."
        self.assertEqual(self.tags(text) & {"go", "rust", "swift", ".net", "spring boot"}, set())

    def test_java_is_not_javascript(self) -> None:
        self.assertNotIn("java", self.tags("JavaScript only"))


class RotationTests(unittest.TestCase):
    def test_a_waiting_workday_feed_is_never_the_resume_point(self) -> None:
        keys = [("a_lever", "lever"), ("b_lever", "lever"), ("c_lever", "lever"), ("d_lever", "lever")]
        workday = [(f"w{i}_workday", "workday") for i in range(5)]
        path = _config([*keys, *workday])
        self.addCleanup(lambda: os.unlink(path))
        storage = FakeStorage()
        pipeline = RecordingPipeline(storage=storage, config_path=path, http_per_call=1,
                                     fetch_result=FeedFetchResult(rows=[], http_requests=1, http_status=200))
        pipeline.run_company_feed_cycle(max_rows=2000, max_http=5)  # 3 Workday turns + 2 others
        self.assertEqual(storage.state["last_company_feed_cursor"], "b_lever")


class StoredTextTests(unittest.TestCase):
    def test_a_refetched_listing_keeps_the_text_already_saved(self) -> None:
        path = _config([("afry_smartrecruiters", "smartrecruiters")])
        self.addCleanup(lambda: os.unlink(path))
        storage = FakeStorage()
        storage.fetch_stored_ad_texts = lambda urls: {"https://x/1": "Full text " * 40}
        pipeline = RecordingPipeline(storage=storage, config_path=path, http_per_call=1,
                                     fetch_result=FeedFetchResult(rows=[], http_requests=1, http_status=200))
        rows = pipeline._with_stored_text("smartrecruiters", [
            {"source_url": "https://x/1", "description": "IT"}, {"source_url": "https://x/2", "description": ""}])
        self.assertTrue(rows[0]["description"].startswith("Full text"))
        self.assertEqual(rows[1]["description"], "")


class VarbiTests(unittest.TestCase):
    RSS = (b'<rss><channel><item><title>Software developer</title><link>https://kth.varbi.com/en/what:job/jobID:1/</link>'
           b"<description>Python</description></item></channel></rss>")

    def test_university_feeds_have_a_country_and_keep_jobs_without_a_location(self) -> None:
        feeds = [f for f in load_company_feeds(FEEDS) if f.provider == "varbi" and f.enabled]
        self.assertEqual(len(feeds), 9)
        for feed in feeds:
            self.assertTrue(feed.location_filters, feed.feed_key)
        with mock.patch.object(simple_boards, "_request", return_value=SimpleNamespace(status_code=200, content=self.RSS)):
            result = simple_boards.fetch_varbi_jobs(feeds[0], timeout_seconds=5, max_rows=10)
        self.assertEqual(len(result.rows), 1)

    def test_a_job_without_a_location_takes_the_country_of_a_sweden_only_feed(self) -> None:
        self.assertEqual(country_code_for_job({"source_kind": "direct_company_ats", "source_name": "varbi"}, ("Sweden",)), "SE")
        self.assertIsNone(country_code_for_job({"source_kind": "direct_company_ats"}, ("Sweden", "Denmark")))


class Jobs2WebPagingTests(unittest.TestCase):
    FEED = CompanyFeed("nordea_jobs2web", "jobs2web", "https://careers.nordea.com/search/?q=&locationsearch=Sweden",
                       "nordea", "Nordea", True, 60, ("Sweden",), ("engineer",))

    @staticmethod
    def page(start: int, count: int, total: int) -> str:
        rows = "".join(
            f'<tr class="data-row"><a class="jobTitle-link" href="/job/{i}/">Engineer {i}</a>'
            f'<span class="jobLocation">Stockholm, SE</span></tr>' for i in range(start, start + count))
        return f"Results <b>{start + 1} – {start + count}</b> of <b>{total}</b>{rows}"

    def fetch(self, total: int, max_http: int) -> FeedFetchResult:
        def request(url: str, *, timeout_seconds: int):
            start = int(url.split("startrow=")[1]) if "startrow=" in url else 0
            return self.page(start, min(25, total - start), total), 200, url
        with mock.patch.object(jobs2web, "_request_html", request):
            return jobs2web.fetch_jobs2web_jobs(self.FEED, timeout_seconds=5, max_rows=150, max_http=max_http)

    def test_reads_every_page(self) -> None:
        result = self.fetch(60, 3)
        self.assertEqual(len(result.rows), 60)
        self.assertTrue(result.listing_complete)

    def test_tile_layout_is_paged_until_a_short_page(self) -> None:
        # Scania: 15 tiles a page, no total anywhere, and further pages only at /tile-search-results/.
        asked: list[str] = []

        def request(url: str, *, timeout_seconds: int):
            asked.append(url)
            start = int(url.split("startrow=")[1]) if "startrow=" in url else 0
            tiles = "".join(
                f'<li class="job-tile job-id-{i} x"><a class="jobTitle-link x" href="/job/{i}/">Engineer {i}</a>'
                f'<div id="job-{i}-desktop-section-location-value">Stockholm, SE</div></li>' for i in range(start, min(start + 15, 17)))
            return tiles, 200, url
        with mock.patch.object(jobs2web, "_request_html", request):
            result = jobs2web.fetch_jobs2web_jobs(self.FEED, timeout_seconds=5, max_rows=150, max_http=3)
        self.assertEqual(len(result.rows), 17)
        self.assertTrue(result.listing_complete)
        self.assertIn("/tile-search-results/?", asked[1])

    def test_a_listing_cut_short_is_never_used_to_remove_jobs(self) -> None:
        result = self.fetch(100, 2)
        self.assertEqual(len(result.rows), 50)
        self.assertFalse(result.listing_complete)
        self.assertTrue(result.listing_truncated)


class OtherCountryClearanceTests(unittest.TestCase):
    """Nordea's Stockholm graduate roles were hidden because of a line that is only for Finland."""

    def required(self, text: str) -> bool:
        from pipeline.classify import classify_job
        from pipeline.main import load_target_profile

        job = {"headline": "Associate AI Engineer", "description": text, "lang": "en", "municipality": "Stockholm, SE"}
        return classify_job(job, load_target_profile("pipeline/config/target_profile.yaml")).security_clearance_required

    def test_a_clearance_for_another_country_is_ignored(self) -> None:
        self.assertFalse(self.required(
            "Build AI tools.\nOnly for candidates in Finland: A security clearance will be performed for the person selected."
            "\nOnly for candidates in Sweden: For union information, please contact us."))

    def test_a_clearance_for_sweden_or_everyone_still_counts(self) -> None:
        self.assertTrue(self.required("Only for candidates in Sweden: A security clearance will be performed."))
        self.assertTrue(self.required("Only for candidates in Finland: Call us. A security clearance is required for this role."))


class NewFeedTests(unittest.TestCase):
    def test_the_missing_companies_are_configured(self) -> None:
        feeds = {f.feed_key: f for f in load_company_feeds(FEEDS)}
        for key in ("nordea_jobs2web", "datadog_greenhouse", "getinge_jobs2web", "skf_jobs2web", "ey_jobs2web"):
            self.assertTrue(feeds[key].enabled, key)
            self.assertTrue(feeds[key].location_filters, key)


class SilentStopTests(unittest.TestCase):
    def test_a_run_that_skips_imports_because_the_limit_is_reached_fails_loudly(self) -> None:
        from pipeline import run_cycle as rc
        from tests.test_run_cycle import FakePipeline, FakeStorage as CycleStorage, settings

        with mock.patch.object(rc, "run_ats_only_cycle", return_value={"company_feeds_skipped": "active_job_budget"}):
            report, code = rc.run_cycle(FakePipeline(CycleStorage()), settings())
        self.assertEqual(code, rc.EXIT_FAILED)
        self.assertTrue(any("MAX_ACTIVE_JOBS" in problem for problem in report["problems"]))


if __name__ == "__main__":
    unittest.main()
