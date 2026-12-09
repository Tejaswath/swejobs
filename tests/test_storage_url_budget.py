"""Every `in.(...)` filter must fit in one request URL and one 1,000-row response.

The 2026-12-09 18:05 and 21:05 ingest runs failed because 200 long Arbeitnow
links in one `source_url=in.(...)` filter made a URL PostgREST rejects with 400.
"""

from __future__ import annotations

import unittest
from urllib.parse import quote

from pipeline.storage import SupabaseStorage

URL_BUDGET = 8000  # encoded characters of the in-filter per request
ROW_CAP = 1000  # PostgREST max rows per response


class _Query:
    def __init__(self, log: list[dict], table: str, tags_per_job: int) -> None:
        self.log = log
        self.entry = {"table": table, "op": None, "column": None, "values": []}
        self.tags_per_job = tags_per_job

    def select(self, *_a, **_k):
        self.entry["op"] = "select"
        return self

    def update(self, *_a, **_k):
        self.entry["op"] = "update"
        return self

    def delete(self, *_a, **_k):
        self.entry["op"] = "delete"
        return self

    def in_(self, column, values):
        self.entry["column"] = column
        self.entry["values"] = list(values)
        return self

    def eq(self, *_a, **_k):
        return self

    def execute(self):
        self.log.append(self.entry)
        values = self.entry["values"]
        if self.entry["op"] != "select":
            return type("R", (), {"data": []})()
        column = self.entry["column"]
        if self.entry["table"] == "job_tags":
            data = [{"job_id": v, "tag": f"t{i}"} for v in values for i in range(self.tags_per_job)]
        elif column == "source_url":
            data = [{"id": i, "source_url": v, "is_active": True} for i, v in enumerate(values)]
        else:
            data = [{"id": v, "payload_hash": "h", "is_active": True} for v in values]
        return type("R", (), {"data": data[:ROW_CAP]})()


class _Client:
    def __init__(self, tags_per_job: int = 11) -> None:
        self.log: list[dict] = []
        self.tags_per_job = tags_per_job

    def table(self, name):
        return _Query(self.log, name, self.tags_per_job)


def _storage(client: _Client) -> SupabaseStorage:
    storage = SupabaseStorage.__new__(SupabaseStorage)
    storage.client = client
    storage.batch_size = 200
    return storage


def _encoded_len(values) -> int:
    return sum(len(quote(f'"{v}"', safe="")) + 3 for v in values)


ARBEITNOW_URLS = [
    f"https://www.arbeitnow.com/jobs/companies/some-company-gmbh-{i}/senior-backend-software-engineer-python-berlin-{100000 + i}"
    for i in range(220)
]
BIG_IDS = [9_000_000_000_000_000 + i for i in range(2500)]


class InFilterBudgetTests(unittest.TestCase):
    def assert_within_budget(self, client: _Client) -> None:
        self.assertTrue(client.log, "expected at least one request")
        for entry in client.log:
            self.assertLessEqual(_encoded_len(entry["values"]), URL_BUDGET, f"{entry['table']} {entry['op']} too long")

    def test_long_source_urls_are_split_by_length(self) -> None:
        client = _Client()
        found = _storage(client).fetch_jobs_by_source_urls(ARBEITNOW_URLS)
        self.assert_within_budget(client)
        self.assertEqual(len(found), len(ARBEITNOW_URLS))

    def test_existing_jobs_lookup_returns_every_row(self) -> None:
        client = _Client()
        found = _storage(client).fetch_existing_jobs(BIG_IDS)
        self.assert_within_budget(client)
        self.assertEqual(len(found), len(BIG_IDS))

    def test_deactivate_covers_every_id(self) -> None:
        client = _Client()
        self.assertEqual(_storage(client).deactivate_jobs(BIG_IDS, removed_at="2026-12-09T00:00:00Z"), len(BIG_IDS))
        self.assert_within_budget(client)
        self.assertEqual(sorted(v for e in client.log for v in e["values"]), BIG_IDS)

    def test_deletes_and_raw_json_clear_are_chunked(self) -> None:
        for method in ("delete_jobs_by_ids", "delete_job_events_by_ids", "delete_weekly_digests_by_ids", "clear_raw_json_for_job_ids"):
            client = _Client()
            self.assertEqual(getattr(_storage(client), method)(BIG_IDS), len(BIG_IDS), method)
            self.assert_within_budget(client)
            self.assertEqual(sorted(v for e in client.log for v in e["values"]), BIG_IDS, method)

    def test_tag_lookup_never_hits_the_row_cap(self) -> None:
        client = _Client(tags_per_job=11)
        rows = _storage(client).fetch_tags_for_jobs(BIG_IDS[:400])
        self.assert_within_budget(client)
        self.assertEqual(len(rows), 400 * 11)

    def test_replace_tags_reads_every_current_tag(self) -> None:
        client = _Client(tags_per_job=11)
        ids = BIG_IDS[:400]
        # Every job already has t0..t10; asking for the same tags must change nothing.
        _storage(client).replace_job_tags({job_id: [f"t{i}" for i in range(11)] for job_id in ids})
        ops = [e["op"] for e in client.log]
        self.assertNotIn("delete", ops)
        self.assertEqual(set(ops), {"select"})


class _PagedQuery:
    """Fake for probe-run history: serves `total` rows, at most 1,000 per request."""

    def __init__(self, total: int, log: list) -> None:
        self.total = total
        self.log = log
        self.start, self.end = 0, ROW_CAP - 1

    def select(self, *_a, **_k):
        return self

    def gte(self, *_a, **_k):
        return self

    def in_(self, _column, values):
        self.log.append(list(values))
        return self

    def order(self, *_a, **_k):
        return self

    def limit(self, *_a, **_k):
        return self

    def range(self, start, end):
        self.start, self.end = start, end
        return self

    def execute(self):
        stop = min(self.total, self.end + 1, self.start + ROW_CAP)
        return type("R", (), {"data": [{"feed_key": f"f{i}"} for i in range(self.start, stop)]})()


class FeedTableTests(unittest.TestCase):
    def test_probe_history_reads_past_the_row_cap(self) -> None:
        log: list = []
        storage = SupabaseStorage.__new__(SupabaseStorage)
        storage.client = type("C", (), {"table": lambda _self, _n: _PagedQuery(2600, log)})()
        rows = storage.fetch_source_feed_probe_runs_since(since_iso="2026-12-01T00:00:00Z")
        self.assertEqual(len(rows), 2600)

    def test_registry_lookup_splits_many_feed_keys(self) -> None:
        log: list = []
        storage = SupabaseStorage.__new__(SupabaseStorage)
        storage.client = type("C", (), {"table": lambda _self, _n: _PagedQuery(0, log)})()
        keys = [f"some_long_company_name_{i}_teamtailor" for i in range(600)]
        storage.fetch_source_feed_registry(feed_keys=keys)
        self.assertEqual(sorted(k for batch in log for k in batch), sorted(keys))
        for batch in log:
            self.assertLessEqual(_encoded_len(batch), URL_BUDGET)


class _AnyPagedQuery:
    """Accepts any filter chain; serves `total` rows, at most 1,000 per request."""

    def __init__(self, total: int) -> None:
        self.total = total
        self.start, self.end = 0, ROW_CAP - 1

    def __getattr__(self, _name):
        return lambda *_a, **_k: self

    def range(self, start, end):
        self.start, self.end = start, end
        return self

    def execute(self):
        stop = min(self.total, self.end + 1, self.start + ROW_CAP)
        return type("R", (), {"data": [{"id": i, "company_canonical": "acme"} for i in range(self.start, stop)]})()


class ActiveJobReadsTests(unittest.TestCase):
    """1,081 jobs were active on 2026-12-09, so a single read silently dropped rows."""

    def _storage(self, total: int) -> SupabaseStorage:
        storage = SupabaseStorage.__new__(SupabaseStorage)
        storage.client = type("C", (), {"table": lambda _self, _n: _AnyPagedQuery(total)})()
        return storage

    def test_reads_past_the_row_cap(self) -> None:
        calls = {
            "fetch_active_jobs_for_graduate_count": {},
            "fetch_active_jobs_for_coverage": {},
            "fetch_active_ats_jobs_for_companies": {"companies": ["acme"]},
            "fetch_jobs_between": {"period_start": "a", "period_end": "b", "target_only": False},
            "fetch_jobs_for_companies": {"company_names": ["acme"], "period_start": "a", "period_end": "b"},
            "fetch_relevance_labels": {},
        }
        for method, kwargs in calls.items():
            rows = getattr(self._storage(2300), method)(**kwargs)
            self.assertEqual(len(rows), 2300, method)

    def test_explicit_limit_still_caps(self) -> None:
        self.assertEqual(len(self._storage(2300).fetch_active_jobs_for_coverage(limit=1500)), 1500)


if __name__ == "__main__":
    unittest.main()
