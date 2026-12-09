from __future__ import annotations

import unittest
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

from pipeline.sources.base import CompanyFeed
from pipeline.sources.workday import fetch_workday_jobs, parse_workday_posted_on

SWEDEN = "6a800a4736884df5826858d435650f45"
ENDPOINT = "https://saabgroup.wd116.myworkdayjobs.com/wday/cxs/saabgroup/Saab_careers/jobs"


def _feed(url: str = f"{ENDPOINT}?locationCountry={SWEDEN}&searchText=software") -> CompanyFeed:
    return CompanyFeed(
        feed_key="saab_workday",
        provider="workday",
        slug_or_url=url,
        company_canonical="saab",
        display_name="Saab",
        enabled=True,
        priority=30,
        location_filters=("Sweden",),
        keywords_any=("software", "engineer"),
    )


class _Response:
    def __init__(self, payload: dict, status: int = 200) -> None:
        self._payload = payload
        self.status_code = status

    def json(self) -> dict:
        return self._payload


def _page(postings: list[dict], total: int) -> dict:
    return {"total": total, "jobPostings": postings}


POSTING = {
    "title": "Software Engineer (Systems)",
    "externalPath": "/job/Stockholm---Solna/Software-Engineer--Systems-_REQ_47280",
    "locationsText": "Stockholm - Solna",
    "postedOn": "Posted 4 Days Ago",
    "bulletFields": ["REQ_47280"],
}


class WorkdaySourceTests(unittest.TestCase):
    def setUp(self) -> None:
        import pipeline.sources.workday as workday

        workday._warmed_hosts.clear()
        for target in ("pipeline.sources.workday._sleep", "pipeline.sources.workday.SESSION.get"):
            patcher = patch(target)
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_sends_country_facet_and_search_text_from_the_feed_url(self) -> None:
        with patch("pipeline.sources.workday.SESSION.post", return_value=_Response(_page([POSTING], 1))) as post:
            fetch_workday_jobs(_feed(), timeout_seconds=5, max_rows=50, max_http=3)
        args, kwargs = post.call_args
        self.assertEqual(args[0], ENDPOINT)
        self.assertEqual(kwargs["json"]["appliedFacets"], {"locationCountry": [SWEDEN]})
        self.assertEqual(kwargs["json"]["searchText"], "software")

    def test_reads_location_from_locations_text_and_builds_stable_rows(self) -> None:
        multi = dict(POSTING, title="Embedded Software Developer", externalPath="/job/Huskvarna/Embedded_R-1", locationsText="3 Locations")
        with patch("pipeline.sources.workday.SESSION.post", return_value=_Response(_page([POSTING, multi], 2))):
            result = fetch_workday_jobs(_feed(), timeout_seconds=5, max_rows=50, max_http=3)
        self.assertEqual(len(result.rows), 2)  # country facet applied: "3 Locations" is still Sweden
        row = result.rows[0]
        self.assertEqual(row["id"], "workday:saab_workday:/job/Stockholm---Solna/Software-Engineer--Systems-_REQ_47280")
        self.assertEqual(
            row["source_url"],
            "https://saabgroup.wd116.myworkdayjobs.com/Saab_careers/job/Stockholm---Solna/Software-Engineer--Systems-_REQ_47280",
        )
        self.assertEqual(row["workplace_address"]["municipality"], "Stockholm - Solna")
        self.assertNotIn("/job/", row["description"])  # no API paths shown as a description

    def test_without_a_facet_the_location_filter_still_applies(self) -> None:
        london = dict(POSTING, externalPath="/job/London/X_R-2", locationsText="London, United Kingdom")
        with patch("pipeline.sources.workday.SESSION.post", return_value=_Response(_page([POSTING, london], 2))):
            result = fetch_workday_jobs(_feed(ENDPOINT), timeout_seconds=5, max_rows=50, max_http=3)
        self.assertEqual([r["workplace_address"]["municipality"] for r in result.rows], ["Stockholm - Solna"])

    def test_cleans_requisition_ids_and_location_counts_out_of_the_location(self) -> None:
        accenture = {"title": "AI Native Software Engineer", "externalPath": "/job/Gothenburg/AI_R00380408", "bulletFields": ["R00380408", "Gothenburg"]}
        multi = dict(POSTING, externalPath="/job/Solna/X_R-9", locationsText="3 Locations")
        with patch("pipeline.sources.workday.SESSION.post", return_value=_Response(_page([accenture, multi], 2))):
            result = fetch_workday_jobs(_feed(), timeout_seconds=5, max_rows=50, max_http=3)
        self.assertEqual([r["workplace_address"]["municipality"] for r in result.rows], ["Gothenburg", "Sweden"])

    def test_stops_at_the_http_cap(self) -> None:
        many = [dict(POSTING, externalPath=f"/job/x_R-{n}") for n in range(20)]
        with patch("pipeline.sources.workday.SESSION.post", return_value=_Response(_page(many, 400))) as post:
            result = fetch_workday_jobs(_feed(), timeout_seconds=5, max_rows=500, max_http=2)
        self.assertEqual(post.call_count, 2)
        self.assertEqual(result.http_requests, 2)


class CloudflareFriendlyTests(unittest.TestCase):
    """Workday sits behind Cloudflare, which answers 429 to rapid requests from cloud runners.

    A probe from a GitHub runner (2026-12-09) showed: the first request passes, quick
    follow-ups get 429, and a client that keeps Cloudflare's cookies gets through again.
    """

    def setUp(self) -> None:
        import pipeline.sources.workday as workday

        self.workday = workday
        workday._last_request_at = None
        workday._warmed_hosts.clear()
        warm = patch("pipeline.sources.workday._warm_up")
        if self._testMethodName.startswith("test_opens_the_careers_page") or self._testMethodName.startswith("test_a_failing_careers_page"):
            return
        warm.start()
        self.addCleanup(warm.stop)

    def test_every_request_goes_through_one_shared_cookie_session(self) -> None:
        import requests

        self.assertIsInstance(self.workday.SESSION, requests.Session)
        with patch("pipeline.sources.workday.requests.post", side_effect=AssertionError("bare requests.post loses cookies")), patch(
            "pipeline.sources.workday.SESSION.post", return_value=_Response(_page([POSTING], 1))
        ) as post, patch("pipeline.sources.workday._sleep"):
            fetch_workday_jobs(_feed(), timeout_seconds=5, max_rows=50, max_http=3)
            fetch_workday_jobs(_feed(ENDPOINT), timeout_seconds=5, max_rows=50, max_http=3)
        self.assertEqual(post.call_count, 2)

    def test_spaces_consecutive_requests(self) -> None:
        clock = [100.0]
        sleeps: list[float] = []

        def fake_sleep(seconds: float) -> None:
            sleeps.append(seconds)
            clock[0] += seconds

        with patch("pipeline.sources.workday.SESSION.post", return_value=_Response(_page([POSTING], 1))), patch(
            "pipeline.sources.workday._monotonic", side_effect=lambda: clock[0]
        ), patch("pipeline.sources.workday._sleep", side_effect=fake_sleep):
            fetch_workday_jobs(_feed(), timeout_seconds=5, max_rows=50, max_http=3)
            clock[0] += 0.5
            fetch_workday_jobs(_feed(ENDPOINT), timeout_seconds=5, max_rows=50, max_http=3)
        self.assertEqual(len(sleeps), 1)
        self.assertAlmostEqual(sleeps[0], self.workday.MIN_REQUEST_INTERVAL_SECONDS - 0.5)

    def test_opens_the_careers_page_once_per_host_before_the_first_search(self) -> None:
        with patch("pipeline.sources.workday.SESSION.get", return_value=_Response({}, status=200)) as get, patch(
            "pipeline.sources.workday.SESSION.post", return_value=_Response(_page([POSTING], 1))
        ), patch("pipeline.sources.workday._sleep"):
            fetch_workday_jobs(_feed(), timeout_seconds=5, max_rows=50, max_http=3)
            fetch_workday_jobs(_feed(ENDPOINT), timeout_seconds=5, max_rows=50, max_http=3)
        get.assert_called_once()
        self.assertEqual(get.call_args[0][0], "https://saabgroup.wd116.myworkdayjobs.com/Saab_careers")

    def test_a_failing_careers_page_does_not_stop_the_search(self) -> None:
        with patch("pipeline.sources.workday.SESSION.get", side_effect=OSError("boom")), patch(
            "pipeline.sources.workday.SESSION.post", return_value=_Response(_page([POSTING], 1))
        ), patch("pipeline.sources.workday._sleep"):
            result = fetch_workday_jobs(_feed(), timeout_seconds=5, max_rows=50, max_http=3)
        self.assertEqual(len(result.rows), 1)

    def test_a_429_is_retried_after_a_cloudflare_sized_pause(self) -> None:
        responses = [_Response({}, status=429), _Response(_page([POSTING], 1))]
        backoff_sleeps: list[float] = []
        with patch("pipeline.sources.workday.SESSION.post", side_effect=responses), patch(
            "pipeline.sources.workday._sleep"
        ), patch("pipeline.retry_utils.time.sleep", side_effect=backoff_sleeps.append):
            result = fetch_workday_jobs(_feed(), timeout_seconds=5, max_rows=50, max_http=3)
        self.assertIsNone(result.error)
        self.assertEqual(len(result.rows), 1)
        self.assertGreaterEqual(backoff_sleeps[0], 3.0)


class PostedOnTests(unittest.TestCase):
    def test_parses_relative_posted_text(self) -> None:
        now = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
        self.assertEqual(parse_workday_posted_on("Posted Today", now=now), now.date().isoformat())
        self.assertEqual(parse_workday_posted_on("Posted Yesterday", now=now), (now - timedelta(days=1)).date().isoformat())
        self.assertEqual(parse_workday_posted_on("Posted 4 Days Ago", now=now), (now - timedelta(days=4)).date().isoformat())
        self.assertEqual(parse_workday_posted_on("Posted 30+ Days Ago", now=now), (now - timedelta(days=30)).date().isoformat())
        self.assertIsNone(parse_workday_posted_on("", now=now))


if __name__ == "__main__":
    unittest.main()
