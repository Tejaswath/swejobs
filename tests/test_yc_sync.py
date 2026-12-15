from __future__ import annotations

import unittest
from datetime import UTC, datetime
from typing import Any

from pipeline import yc_sync

RAW = {
    "id": 30123,
    "name": "Aurorin CAD",
    "slug": "aurorin-cad",
    "website": "https://www.aurorincad.com/",
    "one_liner": "AI copilot for mechanical engineers",
    "batch": "Winter 2026",
    "team_size": 1,
    "all_locations": "San Francisco, CA, USA",
    "regions": ["United States of America", "America / Canada"],
    "tags": ["AI", "B2B"],
    "industry": "B2B",
    "isHiring": True,
    "small_logo_thumb_url": "https://example.com/logo.png",
    "long_description": "not stored",
}


class ParseTests(unittest.TestCase):
    def test_parse_batch_date(self) -> None:
        self.assertEqual(yc_sync.parse_batch_date("Winter 2026"), "2026-01-01")
        self.assertEqual(yc_sync.parse_batch_date("Spring 2025"), "2025-03-01")
        self.assertEqual(yc_sync.parse_batch_date("Summer 2025"), "2025-06-01")
        self.assertEqual(yc_sync.parse_batch_date("Fall 2024"), "2024-09-01")
        self.assertIsNone(yc_sync.parse_batch_date("X25"))
        self.assertIsNone(yc_sync.parse_batch_date(""))

    def test_domain_from_website(self) -> None:
        self.assertEqual(yc_sync.domain_from_website("https://www.acme.ai/home"), "acme.ai")
        self.assertEqual(yc_sync.domain_from_website("acme.io"), "acme.io")
        self.assertEqual(yc_sync.domain_from_website("HTTP://Acme.IO"), "acme.io")
        self.assertEqual(yc_sync.domain_from_website(""), "")

    def test_map_company(self) -> None:
        row = yc_sync.map_company(RAW)
        assert row is not None
        self.assertEqual(row["id"], "30123")
        self.assertEqual(row["slug"], "aurorin-cad")
        self.assertEqual(row["domain"], "aurorincad.com")
        self.assertEqual(row["batch_date"], "2026-01-01")
        self.assertEqual(row["locations"], "San Francisco, CA, USA")
        self.assertEqual(row["logo_url"], "https://example.com/logo.png")
        self.assertTrue(row["is_hiring"])
        self.assertEqual(row["tags"], ["AI", "B2B"])
        # Upserts must never wipe founders/jobs fetched on demand.
        self.assertNotIn("founders", row)
        self.assertNotIn("jobs", row)
        self.assertNotIn("long_description", row)

    def test_map_company_requires_id_and_name(self) -> None:
        self.assertIsNone(yc_sync.map_company({"name": "No id"}))
        self.assertIsNone(yc_sync.map_company({"id": 1, "name": ""}))


class _Query:
    def __init__(self, client: "_FakeClient", table: str) -> None:
        self.client = client
        self.table = table
        self.op: tuple[Any, ...] | None = None

    def upsert(self, rows: list[dict[str, Any]], on_conflict: str) -> "_Query":
        self.op = ("upsert", rows, on_conflict)
        return self

    def select(self, columns: str) -> "_Query":
        self.op = ("select", columns)
        return self

    def update(self, values: dict[str, Any]) -> "_Query":
        self.op = ("update", values)
        return self

    def eq(self, column: str, value: Any) -> "_Query":
        return self

    def in_(self, column: str, values: list[str]) -> "_Query":
        assert self.op is not None
        self.op = (*self.op, list(values))
        return self

    def execute(self) -> Any:
        assert self.op is not None
        self.client.calls.append(self.op)

        class _Result:
            data = [{"id": i} for i in self.client.existing] if self.op[0] == "select" else []

        return _Result()


class _FakeClient:
    def __init__(self, existing: list[str]) -> None:
        self.existing = existing
        self.calls: list[tuple[Any, ...]] = []

    def table(self, name: str) -> _Query:
        return _Query(self, name)


class SyncTests(unittest.TestCase):
    def test_upserts_in_batches_and_unlists_missing(self) -> None:
        companies = [dict(RAW, id=i, name=f"Co {i}") for i in range(450)]
        client = _FakeClient(existing=["1", "2", "old-1", "old-2"])
        result = yc_sync.sync(client, companies, now=datetime(2026, 12, 10, tzinfo=UTC))

        upserts = [call for call in client.calls if call[0] == "upsert"]
        self.assertEqual([len(call[1]) for call in upserts], [200, 200, 50])
        self.assertTrue(all(call[2] == "id" for call in upserts))
        self.assertTrue(all("updated_at" in row for call in upserts for row in call[1]))

        updates = [call for call in client.calls if call[0] == "update"]
        self.assertEqual(len(updates), 1)
        self.assertEqual(updates[0][1]["is_hiring"], False)
        self.assertEqual(sorted(updates[0][2]), ["old-1", "old-2"])
        self.assertEqual(result, {"upserted": 450, "unlisted": 2})


if __name__ == "__main__":
    unittest.main()


class WebsiteSchemeTests(unittest.TestCase):
    def test_non_http_website_is_dropped(self) -> None:
        row = yc_sync.map_company({**RAW, "website": "javascript:alert(1)"})
        assert row is not None
        # startups.website is NOT NULL DEFAULT '': a dropped website must be "", never None.
        self.assertEqual(row["website"], "")
        self.assertEqual(row["domain"], "")

    def test_missing_website_is_empty_string(self) -> None:
        for value in (None, "", "   "):
            row = yc_sync.map_company({**RAW, "website": value})
            assert row is not None
            self.assertEqual(row["website"], "")

    def test_http_website_is_kept(self) -> None:
        row = yc_sync.map_company(RAW)
        assert row is not None
        self.assertEqual(row["website"], "https://www.aurorincad.com/")
