"""Guards against the free-tier storage/egress blowup: unchanged rows are not rewritten,
raw_json is not stored by default, tags are diffed, and lean selects are used."""

from __future__ import annotations

import unittest

from pipeline.storage import SupabaseStorage, payload_hash
from tests.test_jobtech_guardrails import FakeStorage, make_pipeline


class ExistingAwareStorage(FakeStorage):
    def __init__(self, existing: dict[int, dict]) -> None:
        super().__init__()
        self.existing = existing
        self.inserted_events: list[dict] = []

    def fetch_existing_jobs(self, job_ids: list[int]) -> dict[int, dict]:
        return {job_id: row for job_id, row in self.existing.items() if job_id in job_ids}

    def insert_job_events(self, events: list[dict]) -> None:
        self.inserted_events.extend(events)


def job(job_id: int, *, hash_value: str, active: bool = True) -> dict:
    return {"id": job_id, "payload_hash": hash_value, "is_active": active, "headline": f"Job {job_id}"}


class ChangedOnlyWriteTests(unittest.TestCase):
    def test_unchanged_rows_are_not_rewritten(self) -> None:
        storage = ExistingAwareStorage(
            {
                1: {"id": 1, "payload_hash": "same", "is_active": True},
                2: {"id": 2, "payload_hash": "old", "is_active": True},
                3: {"id": 3, "payload_hash": "same3", "is_active": False},
            }
        )
        pipeline = make_pipeline(storage)
        jobs = [
            job(1, hash_value="same"),  # unchanged -> skipped
            job(2, hash_value="new"),  # payload changed -> written
            job(3, hash_value="same3"),  # reactivated -> written
            job(4, hash_value="fresh"),  # new -> written
        ]
        tags = {1: ["a"], 2: ["b"], 3: ["c"], 4: ["d"]}

        written = pipeline._persist_changed(jobs=jobs, tags_by_job_id=tags)

        self.assertEqual(written, 3)
        self.assertEqual(len(storage.persisted_batches), 1)
        batch = storage.persisted_batches[0]
        self.assertEqual(sorted(row["id"] for row in batch["jobs"]), [2, 3, 4])
        self.assertEqual(sorted(batch["tags"]), [2, 3, 4])
        self.assertEqual(
            sorted((event["job_id"], event["event_type"]) for event in batch["events"]),
            [(2, "updated"), (4, "created")],
        )

    def test_all_unchanged_writes_nothing(self) -> None:
        storage = ExistingAwareStorage({1: {"id": 1, "payload_hash": "h", "is_active": True}})
        pipeline = make_pipeline(storage)

        written = pipeline._persist_changed(jobs=[job(1, hash_value="h")], tags_by_job_id={1: ["x"]})

        self.assertEqual(written, 0)
        self.assertEqual(storage.persisted_batches, [])

    def test_legacy_row_without_hash_compares_raw_json(self) -> None:
        raw = {"title": "Backend"}
        storage = ExistingAwareStorage({1: {"id": 1, "payload_hash": None, "raw_json": raw, "is_active": True}})
        pipeline = make_pipeline(storage)

        written = pipeline._persist_changed(jobs=[job(1, hash_value=payload_hash(raw))], tags_by_job_id={})

        self.assertEqual(written, 0)


class RawJsonTests(unittest.TestCase):
    def test_raw_json_is_dropped_by_default_but_hash_is_kept(self) -> None:
        pipeline = make_pipeline(FakeStorage())
        self.assertFalse(pipeline.store_raw_json)
        raw = {
            "id": "123",
            "headline": "Junior Backend Developer",
            "employer": {"name": "Acme AB"},
            "description": {"text": "Python and SQL."},
            "webpage_url": "https://example.com/jobs/123",
        }

        row, _ = pipeline._classify_and_prepare(raw)

        self.assertIsNone(row["raw_json"])
        self.assertTrue(row["payload_hash"])


class _Result:
    def __init__(self, data):
        self.data = data
        self.count = None


class _Query:
    """Records the chain of calls a storage method makes against a table."""

    def __init__(self, client: "_FakeClient", table: str) -> None:
        self.client = client
        self.table = table
        self.calls: list[tuple] = []
        client.queries.append(self)

    def __getattr__(self, name):
        def method(*args, **kwargs):
            self.calls.append((name, args, kwargs))
            return self

        return method

    def execute(self):
        if self.table == "job_tags" and self.calls and self.calls[0][0] == "select":
            return _Result(self.client.current_tags)
        return _Result([])


class _FakeClient:
    def __init__(self, current_tags: list[dict] | None = None) -> None:
        self.queries: list[_Query] = []
        self.current_tags = current_tags or []

    def table(self, name: str) -> _Query:
        return _Query(self, name)


def _storage_with(client: _FakeClient) -> SupabaseStorage:
    storage = SupabaseStorage.__new__(SupabaseStorage)
    storage.client = client
    storage.batch_size = 200
    return storage


class StorageQueryShapeTests(unittest.TestCase):
    def test_replace_job_tags_only_touches_differences(self) -> None:
        client = _FakeClient(current_tags=[{"job_id": 1, "tag": "keep"}, {"job_id": 1, "tag": "stale"}])
        storage = _storage_with(client)

        storage.replace_job_tags({1: ["keep", "added"]})

        ops = [(q.table, q.calls[0][0]) for q in client.queries]
        self.assertIn(("job_tags", "delete"), ops)
        delete_query = next(q for q in client.queries if q.calls[0][0] == "delete")
        self.assertIn(("in_", ("tag", ["stale"]), {}), delete_query.calls)
        insert_query = next(q for q in client.queries if q.calls[0][0] == "insert")
        self.assertEqual(insert_query.calls[0][1][0], [{"job_id": 1, "tag": "added"}])

    def test_replace_job_tags_noop_when_unchanged(self) -> None:
        client = _FakeClient(current_tags=[{"job_id": 1, "tag": "a"}])
        storage = _storage_with(client)

        storage.replace_job_tags({1: ["a"]})

        self.assertEqual([q.calls[0][0] for q in client.queries], ["select"])

    def test_lean_selects_never_download_raw_json(self) -> None:
        client = _FakeClient()
        storage = _storage_with(client)

        storage.fetch_existing_jobs([1])
        storage.fetch_active_jobs_for_company_source(source_provider="teamtailor", source_company_key="acme")
        storage.fetch_jobs_by_source_urls(["https://example.com/a"])

        for query in client.queries:
            selected = next(args[0] for name, args, _ in query.calls if name == "select")
            self.assertNotIn("raw_json", selected)
        reconcile = client.queries[1]
        self.assertTrue(any(name == "or_" for name, _, _ in reconcile.calls), "company filter must run server-side")


if __name__ == "__main__":
    unittest.main()


class IngestionStateChunkTests(unittest.TestCase):
    def test_many_keys_are_read_in_small_batches(self) -> None:
        """145 feeds x 5 keys in one `in.(...)` filter is a URL PostgREST rejects with 400."""
        batches: list[list[str]] = []

        class Query:
            def __init__(self) -> None:
                self.keys: list[str] = []

            def select(self, *_):
                return self

            def in_(self, _column, keys):
                self.keys = list(keys)
                return self

            def execute(self):
                batches.append(self.keys)
                return type("R", (), {"data": [{"key": key, "value": "v"} for key in self.keys]})()

        class Client:
            def table(self, _name):
                return Query()

        storage = SupabaseStorage.__new__(SupabaseStorage)
        storage.client = Client()
        keys = [f"feed:feed_{index}:last_success_at" for index in range(725)]
        result = storage.get_ingestion_state(keys)
        self.assertEqual(len(result), 725)
        self.assertGreater(len(batches), 1)
        self.assertTrue(all(len(batch) <= 100 for batch in batches))
