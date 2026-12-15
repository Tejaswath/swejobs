"""A classifier fix (e.g. reading "Five years") must reach rows already stored when the feed re-fetches them."""
from __future__ import annotations

import unittest

from pipeline.ingest import IngestionPipeline


def _job(**fields):
    return {"id": 1, "payload_hash": "same", "is_active": True, "years_required_min": None, "career_stage": "unknown",
            "swedish_required": False, **fields}


class ChangedJobsTests(unittest.TestCase):
    def test_unchanged_row_is_skipped(self) -> None:
        stored = {1: _job()}
        self.assertEqual(IngestionPipeline._changed_jobs([_job()], stored), [])

    def test_new_years_requirement_rewrites_the_row(self) -> None:
        stored = {1: _job()}
        self.assertEqual(len(IngestionPipeline._changed_jobs([_job(years_required_min=5)], stored)), 1)

    def test_new_career_stage_rewrites_the_row(self) -> None:
        stored = {1: _job()}
        self.assertEqual(len(IngestionPipeline._changed_jobs([_job(career_stage="senior")], stored)), 1)

    def test_stored_row_without_the_columns_is_not_rewritten(self) -> None:
        stored = {1: {"id": 1, "payload_hash": "same", "is_active": True}}
        self.assertEqual(IngestionPipeline._changed_jobs([_job(years_required_min=5)], stored), [])


if __name__ == "__main__":
    unittest.main()
