"""Varbi RSS boards: Swedish universities (KTH, Uppsala, Lund, ...) publish every open job in one feed."""
from __future__ import annotations

import unittest
from typing import Any
from unittest import mock

from pipeline.sources import simple_boards
from pipeline.sources.base import SUPPORTED_FEED_PROVIDERS, CompanyFeed

RSS = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>New jobs at KTH</title>
<item><title>Research Engineer in Machine Learning</title><link>https://kth.varbi.com/en/what:job/jobID:111/</link>
<description>Build &lt;b&gt;ML&lt;/b&gt; software in Python.</description><pubDate>Tue, 15 Dec 2026 00:00:00 +0100</pubDate></item>
<item><title>Amanuens</title><link>https://kth.varbi.com/en/what:job/jobID:222/</link>
<description>Teaching help.</description><pubDate>Thu, 10 Dec 2026 00:00:00 +0100</pubDate></item>
</channel></rss>"""


def _feed(**overrides: Any) -> CompanyFeed:
    values: dict[str, Any] = {
        "feed_key": "kth_varbi",
        "provider": "varbi",
        "slug_or_url": "kth",
        "company_canonical": "kth royal institute of technology",
        "display_name": "KTH",
        "enabled": True,
        "priority": 60,
        "location_filters": (),
        "keywords_any": ("research engineer", "developer"),
    }
    values.update(overrides)
    return CompanyFeed(**values)


class _Response:
    def __init__(self, status: int, content: bytes) -> None:
        self.status_code = status
        self.content = content

    def json(self) -> Any:
        raise ValueError("not json")


class VarbiTests(unittest.TestCase):
    def test_varbi_is_a_supported_provider(self) -> None:
        self.assertIn("varbi", SUPPORTED_FEED_PROVIDERS)

    def test_endpoint_from_slug_or_url(self) -> None:
        self.assertEqual(simple_boards.varbi_endpoint(_feed()), "https://kth.varbi.com/what:rssfeed/")
        self.assertEqual(
            simple_boards.varbi_endpoint(_feed(slug_or_url="https://uu.varbi.com/")),
            "https://uu.varbi.com/what:rssfeed/",
        )

    def test_keeps_matching_titles_and_marks_the_listing_complete(self) -> None:
        with mock.patch.object(simple_boards, "_request", return_value=_Response(200, RSS.encode())):
            result = simple_boards.fetch_varbi_jobs(_feed(), timeout_seconds=5, max_rows=50)
        self.assertIsNone(result.error)
        self.assertEqual([row["headline"] for row in result.rows], ["Research Engineer in Machine Learning"])
        row = result.rows[0]
        self.assertEqual(row["id"], "varbi:kth_varbi:111")
        self.assertEqual(row["source_url"], "https://kth.varbi.com/en/what:job/jobID:111/")
        self.assertEqual(row["description"], "Build ML software in Python.")
        self.assertTrue(str(row["publication_date"]).startswith("2026-12-15"))
        self.assertEqual(result.provider_rows_before_filters, 2)
        # The feed lists every open job, so a job that leaves it has closed.
        self.assertTrue(result.listing_complete)

    def test_bad_xml_is_an_invalid_payload(self) -> None:
        with mock.patch.object(simple_boards, "_request", return_value=_Response(200, b"<html>oops")):
            result = simple_boards.fetch_varbi_jobs(_feed(), timeout_seconds=5, max_rows=50)
        self.assertEqual(result.error, "invalid_payload")
        self.assertFalse(result.listing_complete)


if __name__ == "__main__":
    unittest.main()
