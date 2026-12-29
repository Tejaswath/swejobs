"""Jobs already stored get newly recognised skills in batches, without losing the tags they have."""
from __future__ import annotations

import unittest
from types import SimpleNamespace
from unittest import mock

from pipeline import skill_tags


class Storage:
    def __init__(self, count: int) -> None:
        self.rows = [{"id": i, "headline": "Developer", "description": "C# and .NET"} for i in range(1, count + 1)]
        self.state: dict[str, str] = {}
        self.tagged: dict[int, list[str]] = {}

    def get_ingestion_state(self, keys):
        return {k: self.state[k] for k in keys if k in self.state}

    def upsert_ingestion_state(self, values):
        self.state.update(values)

    def fetch_jobs_raw_batch(self, *, after_id, limit, active_only):
        assert active_only
        return [r for r in self.rows if r["id"] > after_id][:limit]

    def replace_job_tags(self, tags, *, keep_existing):
        assert keep_existing
        self.tagged.update(tags)


class RefreshTests(unittest.TestCase):
    def test_every_job_is_done_once_then_it_stops(self) -> None:
        storage = Storage(5)
        pipeline = SimpleNamespace(storage=storage)
        with mock.patch.object(skill_tags, "BATCH", 2), mock.patch.object(skill_tags, "BATCHES_PER_RUN", 1):
            statuses = [skill_tags.refresh_skill_tags(pipeline)["status"] for _ in range(4)]
        self.assertEqual(statuses, ["in_progress", "in_progress", "done", "done"])
        self.assertEqual(sorted(storage.tagged), [1, 2, 3, 4, 5])
        self.assertEqual(storage.tagged[1], [".net", "c#"])


if __name__ == "__main__":
    unittest.main()
