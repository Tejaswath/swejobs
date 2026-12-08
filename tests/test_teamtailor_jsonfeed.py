from __future__ import annotations

from typing import Any

import unittest
from unittest import mock

from pipeline.sources import teamtailor
from pipeline.sources.base import CompanyFeed


def _feed(**overrides: Any) -> CompanyFeed:
    values: dict[str, Any] = {
        "feed_key": "omegapoint_teamtailor",
        "provider": "teamtailor",
        "slug_or_url": "omegapoint",
        "company_canonical": "omegapoint",
        "display_name": "Omegapoint",
        "enabled": True,
        "priority": 30,
        "location_filters": ("Stockholm", "Göteborg", "Sweden"),
        "keywords_any": ("developer", "engineer", "utvecklare"),
    }
    values.update(overrides)
    return CompanyFeed(**values)


def _item(item_id: str, title: str, city: str, country: str = "SE") -> dict[str, Any]:
    return {
        "id": item_id,
        "title": title,
        "url": f"https://omegapoint.teamtailor.com/jobs/{item_id}",
        "date_published": "2026-11-11T11:15:13+01:00",
        "content_html": "<p>Vi söker en utvecklare.</p>",
        "_jobposting": {
            "@type": "JobPosting",
            "jobLocation": [{"@type": "Place", "address": {"addressLocality": city, "addressCountry": country}}],
        },
    }


# Teamtailor's /jobs.json is a JSON Feed: no top-level location; it lives in _jobposting.jobLocation.
JSON_FEED = {
    "version": "https://jsonfeed.org/version/1.1",
    "title": "Omegapoint",
    "items": [
        _item("1", "Backend Developer", "Göteborg"),
        _item("2", "Cloud Engineer", "Stockholm"),
        _item("3", "Backend Developer", "Oslo", "NO"),
        # Description says "utvecklare" but the role is not engineering: must be dropped.
        _item("4", "Product Manager", "Stockholm"),
    ],
}


class _Response:
    status_code = 200
    url = "https://omegapoint.teamtailor.com/jobs.json"

    def json(self) -> Any:
        return JSON_FEED

    def raise_for_status(self) -> None:
        return None


class TeamtailorJsonFeedTests(unittest.TestCase):
    def _fetch(self) -> tuple[Any, mock.MagicMock]:
        with mock.patch.object(teamtailor.requests, "get", return_value=_Response()) as get:
            result = teamtailor.fetch_teamtailor_jobs(_feed(), timeout_seconds=5, max_rows=50)
        return result, get

    def test_reads_location_from_jobposting(self) -> None:
        result, _ = self._fetch()
        cities = sorted(row["workplace_address"]["city"] for row in result.rows)
        self.assertEqual(len(result.rows), 2)
        self.assertTrue(cities[0].startswith("Göteborg"))
        self.assertTrue(cities[1].startswith("Stockholm"))

    def test_uses_json_feed_description_and_date(self) -> None:
        result, _ = self._fetch()
        row = next(row for row in result.rows if row["headline"] == "Backend Developer")
        self.assertIn("utvecklare", row["description"])
        self.assertNotIn("<p>", row["description"])
        self.assertEqual(row["publication_date"], "2026-11-11T11:15:13+01:00")

    def test_matches_keywords_on_title_only(self) -> None:
        result, _ = self._fetch()
        self.assertNotIn("Product Manager", [row["headline"] for row in result.rows])

    def test_does_not_narrow_to_first_city_on_the_server(self) -> None:
        _, get = self._fetch()
        params = get.call_args.kwargs.get("params") or {}
        self.assertNotIn("location", params)


class _HtmlResponse(_Response):
    def json(self) -> Any:
        raise ValueError("not json")


class TeamtailorCustomDomainTests(unittest.TestCase):
    def test_custom_domain_reads_the_full_json_feed(self) -> None:
        feed = _feed(slug_or_url="https://career.example.se/")
        with mock.patch.object(teamtailor.requests, "get", return_value=_Response()) as get, mock.patch.object(
            teamtailor, "_fetch_teamtailor_custom_site_jobs"
        ) as html_path:
            result = teamtailor.fetch_teamtailor_jobs(feed, timeout_seconds=5, max_rows=50)
        self.assertEqual(get.call_args.args[0], "https://career.example.se/jobs.json")
        html_path.assert_not_called()
        self.assertEqual(len(result.rows), 2)

    def test_custom_domain_falls_back_to_html_when_there_is_no_json_feed(self) -> None:
        feed = _feed(slug_or_url="https://career.example.se/")
        fallback = teamtailor.FeedFetchResult(rows=[{"id": "html"}], http_requests=1, http_status=200)
        with mock.patch.object(teamtailor.requests, "get", return_value=_HtmlResponse()), mock.patch.object(
            teamtailor, "_fetch_teamtailor_custom_site_jobs", return_value=fallback
        ) as html_path:
            result = teamtailor.fetch_teamtailor_jobs(feed, timeout_seconds=5, max_rows=50)
        html_path.assert_called_once()
        self.assertEqual(result.rows, [{"id": "html"}])


if __name__ == "__main__":
    unittest.main()
