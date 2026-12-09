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
    def test_sends_country_facet_and_search_text_from_the_feed_url(self) -> None:
        with patch("pipeline.sources.workday.requests.post", return_value=_Response(_page([POSTING], 1))) as post:
            fetch_workday_jobs(_feed(), timeout_seconds=5, max_rows=50, max_http=3)
        args, kwargs = post.call_args
        self.assertEqual(args[0], ENDPOINT)
        self.assertEqual(kwargs["json"]["appliedFacets"], {"locationCountry": [SWEDEN]})
        self.assertEqual(kwargs["json"]["searchText"], "software")

    def test_reads_location_from_locations_text_and_builds_stable_rows(self) -> None:
        multi = dict(POSTING, title="Embedded Software Developer", externalPath="/job/Huskvarna/Embedded_R-1", locationsText="3 Locations")
        with patch("pipeline.sources.workday.requests.post", return_value=_Response(_page([POSTING, multi], 2))):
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
        with patch("pipeline.sources.workday.requests.post", return_value=_Response(_page([POSTING, london], 2))):
            result = fetch_workday_jobs(_feed(ENDPOINT), timeout_seconds=5, max_rows=50, max_http=3)
        self.assertEqual([r["workplace_address"]["municipality"] for r in result.rows], ["Stockholm - Solna"])

    def test_cleans_requisition_ids_and_location_counts_out_of_the_location(self) -> None:
        accenture = {"title": "AI Native Software Engineer", "externalPath": "/job/Gothenburg/AI_R00380408", "bulletFields": ["R00380408", "Gothenburg"]}
        multi = dict(POSTING, externalPath="/job/Solna/X_R-9", locationsText="3 Locations")
        with patch("pipeline.sources.workday.requests.post", return_value=_Response(_page([accenture, multi], 2))):
            result = fetch_workday_jobs(_feed(), timeout_seconds=5, max_rows=50, max_http=3)
        self.assertEqual([r["workplace_address"]["municipality"] for r in result.rows], ["Gothenburg", "Sweden"])

    def test_stops_at_the_http_cap(self) -> None:
        many = [dict(POSTING, externalPath=f"/job/x_R-{n}") for n in range(20)]
        with patch("pipeline.sources.workday.requests.post", return_value=_Response(_page(many, 400))) as post:
            result = fetch_workday_jobs(_feed(), timeout_seconds=5, max_rows=500, max_http=2)
        self.assertEqual(post.call_count, 2)
        self.assertEqual(result.http_requests, 2)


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
