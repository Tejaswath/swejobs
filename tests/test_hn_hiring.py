"""HN "Who is hiring?" (monthly thread, via HN's Algolia API): posts that are in the Nordics or remote from Europe."""
from __future__ import annotations

import unittest
from typing import Any

from pipeline.sources import hn_hiring

POSTS = [
    {"id": 1, "created_at": "2026-12-01T17:00:00Z",
     "text": "Pango.ai (YC S26) | Founding Engineer (Full-stack) | Stockholm, Sweden | Hybrid | Full-time | Visa sponsorship possible<p>We build agents in Python.</p>"},
    {"id": 2, "created_at": "2026-12-01T17:05:00Z",
     "text": "Mastra | AI Engineer | REMOTE (AMER or EMEA time zones) | Full-time<p>TypeScript agents.</p>"},
    {"id": 3, "created_at": "2026-12-01T17:10:00Z",
     "text": "Acme | Backend Engineer | ONSITE | San Francisco, CA | Full-time<p>Go.</p>"},
    {"id": 4, "created_at": "2026-12-01T17:20:00Z",
     "text": "We The Flywheel | QA Engineer | REMOTE (worldwide) | Contract, hourly, 10-20 h/week<p>x</p>"},
    {"id": 5, "created_at": "2026-12-01T17:30:00Z",
     "text": "SEEKING WORK | Remote (CET) | Python developer<p>Hire me.</p>"},
    {"id": 6, "created_at": "2026-12-01T17:40:00Z", "text": None},
]
THREAD = {"id": 50716606, "title": "Ask HN: Who is hiring? (December 2026)", "children": POSTS}
SEARCH = {"hits": [
    {"objectID": "50716605", "title": "Ask HN: Who wants to be hired? (December 2026)"},
    {"objectID": "50716606", "title": "Ask HN: Who is hiring? (December 2026)"},
]}


class _Response:
    def __init__(self, payload: Any) -> None:
        self._payload = payload
        self.status_code = 200

    def raise_for_status(self) -> None:
        return None

    def json(self) -> Any:
        return self._payload


def fake_get(url: str, **_: Any) -> _Response:
    return _Response(SEARCH if "search_by_date" in url else THREAD)


class HnHiringTests(unittest.TestCase):
    def test_keeps_nordic_and_europe_remote_full_time_posts(self) -> None:
        result = hn_hiring.fetch_hn_hiring_jobs(get=fake_get)
        self.assertIsNone(result.error)
        self.assertEqual(result.http_requests, 2)
        self.assertEqual(result.thread_id, "50716606")
        self.assertEqual([row["employer_name"] for row in result.rows], ["Pango.ai (YC S26)", "Mastra"])

    def test_row_shape_links_to_the_comment(self) -> None:
        row = hn_hiring.fetch_hn_hiring_jobs(get=fake_get).rows[0]
        self.assertEqual(row["id"], "hn:1")
        self.assertEqual(row["headline"], "Founding Engineer (Full-stack)")
        self.assertEqual(row["source_url"], "https://news.ycombinator.com/item?id=1")
        self.assertEqual(row["source_kind"], "public_board")
        self.assertIn("Stockholm", row["workplace_address"]["municipality"])
        self.assertIn("We build agents in Python.", row["description"])

    def test_remote_europe_post_reads_as_remote(self) -> None:
        row = hn_hiring.fetch_hn_hiring_jobs(get=fake_get).rows[1]
        self.assertTrue(row["remote_flag"])
        self.assertEqual(row["workplace_address"]["municipality"], "Remote (Europe)")
        self.assertIn("EMEA", row["workplace_address"]["region"])

    def test_company_name_drops_its_link(self) -> None:
        row = hn_hiring.post_to_row({"id": 9, "text": "Distru ( https://www.distru.com ) | AI Product Engineer | REMOTE (Europe) | Full-Time"})
        assert row is not None
        self.assertEqual(row["employer_name"], "Distru")


if __name__ == "__main__":
    unittest.main()
