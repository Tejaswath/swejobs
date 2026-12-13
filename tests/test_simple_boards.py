"""Recruitee, Personio and Workable boards (Trackman, Otovo, SemiQon, Strise use them)."""
from __future__ import annotations

import unittest
from typing import Any
from unittest import mock

from pipeline.sources import simple_boards
from pipeline.sources.base import SUPPORTED_FEED_PROVIDERS, CompanyFeed

NORDICS = ("Sweden", "Denmark", "Norway", "Finland")


def _feed(provider: str, slug: str, **overrides: Any) -> CompanyFeed:
    values: dict[str, Any] = {
        "feed_key": f"x_{provider}",
        "provider": provider,
        "slug_or_url": slug,
        "company_canonical": "example",
        "display_name": "Example",
        "enabled": True,
        "priority": 40,
        "location_filters": NORDICS,
        "keywords_any": ("engineer", "developer"),
    }
    values.update(overrides)
    return CompanyFeed(**values)


class _Response:
    def __init__(self, status: int, payload: Any = None, content: bytes = b"") -> None:
        self.status_code = status
        self._payload = payload
        self.content = content

    def json(self) -> Any:
        if self._payload is None:
            raise ValueError("no json")
        return self._payload


RECRUITEE = {
    "offers": [
        {
            "id": 1,
            "title": "Software Engineer, Range",
            "status": "published",
            "location": "Hørsholm, Sjælland, Denmark",
            "city": "Hørsholm",
            "country": "Denmark",
            "description": "<p>Build golf software.</p>",
            "requirements": "<p>Python.</p>",
            "careers_url": "https://careers.trackman.com/o/software-engineer",
            "published_at": "2026-12-02 14:44:31 UTC",
        },
        {"id": 2, "title": "Product Designer", "status": "published", "location": "Vedbæk, Denmark", "country": "Denmark"},
        {"id": 3, "title": "Backend Developer", "status": "published", "location": "Austin, Texas", "country": "United States"},
    ]
}

PERSONIO = b"""<?xml version="1.0" encoding="UTF-8"?>
<workzag-jobs>
<position><id>11</id><office>Espoo</office><name>Quantum Software Engineer</name>
<jobDescriptions><jobDescription><name>Role</name><value>&lt;p&gt;Write control software.&lt;/p&gt;</value></jobDescription></jobDescriptions>
<createdAt>2026-12-01T10:00:00+00:00</createdAt><applyUrl>https://semiqon.jobs.personio.de/job/11</applyUrl></position>
<position><id>12</id><office>London</office><name>Firmware Engineer</name><jobDescriptions></jobDescriptions></position>
</workzag-jobs>"""

WORKABLE = {
    "name": "Strise",
    "jobs": [
        {"title": "Software Engineer", "shortcode": "AB1", "city": "Oslo", "country": "Norway", "url": "https://apply.workable.com/j/AB1",
         "published_on": "2026-12-01", "description": "<p>Fight financial crime.</p>", "locations": []},
        {"title": "Account Executive", "shortcode": "AB2", "city": "Oslo", "country": "Norway"},
        {"title": "Backend Engineer", "shortcode": "AB3", "city": "London", "country": "United Kingdom"},
    ],
}


class RecruiteeTests(unittest.TestCase):
    def test_keeps_nordic_engineering_offers_with_full_text(self) -> None:
        seen: list[str] = []

        def fake_get(url: str, **_: Any) -> _Response:
            seen.append(url)
            return _Response(200, RECRUITEE)

        with mock.patch.object(simple_boards.requests, "get", fake_get):
            result = simple_boards.fetch_recruitee_jobs(_feed("recruitee", "trackman"), timeout_seconds=5, max_rows=10)
        self.assertEqual(seen, ["https://trackman.recruitee.com/api/offers/"])
        self.assertEqual([row["headline"] for row in result.rows], ["Software Engineer, Range"])
        row = result.rows[0]
        self.assertEqual(row["source_url"], "https://careers.trackman.com/o/software-engineer")
        self.assertIn("Build golf software", row["description"])
        self.assertIn("Denmark", row["workplace_address"]["region"])
        self.assertEqual(result.provider_rows_before_filters, 3)

    def test_custom_careers_site(self) -> None:
        self.assertEqual(
            simple_boards.recruitee_endpoint(_feed("recruitee", "https://careers.otovo.com")),
            "https://careers.otovo.com/api/offers/",
        )


class PersonioTests(unittest.TestCase):
    def test_parses_the_xml_feed(self) -> None:
        with mock.patch.object(simple_boards.requests, "get", lambda url, **_: _Response(200, content=PERSONIO)):
            result = simple_boards.fetch_personio_jobs(_feed("personio", "semiqon"), timeout_seconds=5, max_rows=10)
        self.assertEqual([row["headline"] for row in result.rows], ["Quantum Software Engineer"])
        self.assertIn("Write control software", result.rows[0]["description"])
        self.assertEqual(result.rows[0]["id"], "personio:x_personio:11")

    def test_broken_xml_is_an_invalid_payload(self) -> None:
        with mock.patch.object(simple_boards.requests, "get", lambda url, **_: _Response(200, content=b"<html")):
            result = simple_boards.fetch_personio_jobs(_feed("personio", "semiqon"), timeout_seconds=5, max_rows=10)
        self.assertEqual(result.error, "invalid_payload")


class WorkableTests(unittest.TestCase):
    def test_keeps_nordic_engineering_jobs(self) -> None:
        with mock.patch.object(simple_boards.requests, "get", lambda url, **_: _Response(200, WORKABLE)):
            result = simple_boards.fetch_workable_jobs(_feed("workable", "strise"), timeout_seconds=5, max_rows=10)
        self.assertEqual([row["headline"] for row in result.rows], ["Software Engineer"])
        self.assertEqual(result.rows[0]["source_provider"], "workable")

    def test_http_error_is_reported(self) -> None:
        with mock.patch.object(simple_boards.requests, "get", lambda url, **_: _Response(404, {})):
            result = simple_boards.fetch_workable_jobs(_feed("workable", "strise"), timeout_seconds=5, max_rows=10)
        self.assertEqual(result.error, "http_404")
        self.assertEqual(result.rows, [])


class RegistrationTests(unittest.TestCase):
    def test_new_providers_are_supported_and_dispatched(self) -> None:
        for provider in ("recruitee", "personio", "workable"):
            self.assertIn(provider, SUPPORTED_FEED_PROVIDERS)
        from pipeline.ingest import IngestionPipeline

        pipeline = IngestionPipeline.__new__(IngestionPipeline)
        pipeline.request_timeout_seconds = 5
        with mock.patch.object(simple_boards.requests, "get", lambda url, **_: _Response(200, WORKABLE)):
            result = pipeline._fetch_company_feed(_feed("workable", "strise"), max_rows=5, max_http=1)
        self.assertEqual(len(result.rows), 1)


if __name__ == "__main__":
    unittest.main()


class JsonLdGraphTests(unittest.TestCase):
    def test_nested_graph_is_walked_once_and_bounded(self) -> None:
        import json
        import time

        from pipeline.sources.html_fallback import _parse_job_postings_from_html

        payload: dict = {"@type": "JobPosting", "title": "Engineer"}
        for _ in range(40):
            payload = {"@graph": [payload]}
        html = f'<script type="application/ld+json">{json.dumps(payload)}</script>'
        started = time.monotonic()
        postings = _parse_job_postings_from_html(html)
        self.assertLess(time.monotonic() - started, 2)
        self.assertLessEqual(len(postings), 1)

    def test_too_deep_json_is_ignored(self) -> None:
        from pipeline.sources.html_fallback import _parse_job_postings_from_html

        html = '<script type="application/ld+json">' + "[" * 100000 + "]" * 100000 + "</script>"
        self.assertEqual(_parse_job_postings_from_html(html), [])

    def test_plain_graph_still_finds_postings(self) -> None:
        from pipeline.sources.html_fallback import _parse_job_postings_from_html

        html = '<script type="application/ld+json">{"@graph":[{"@type":"JobPosting","title":"A"},{"@type":"Organization"}]}</script>'
        self.assertEqual([p["title"] for p in _parse_job_postings_from_html(html)], ["A"])
