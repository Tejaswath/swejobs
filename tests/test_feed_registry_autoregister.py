from __future__ import annotations

import unittest
from unittest.mock import patch

from pipeline.retry_utils import is_permanent_db_error, run_with_backoff
from pipeline.sources.base import CompanyFeed
from pipeline.v3_runtime import register_missing_feeds


def _feed(key: str, enabled: bool = True) -> CompanyFeed:
    return CompanyFeed(
        feed_key=key,
        provider="teamtailor",
        slug_or_url=key,
        company_canonical=key.split("_")[0],
        display_name=None,
        enabled=enabled,
        priority=0,
        location_filters=(),
        keywords_any=(),
    )


class RegistryFake:
    def __init__(self, existing: list[str]) -> None:
        self.rows = [{"feed_key": key, "quality_band": "demoted", "enabled": False} for key in existing]
        self.upserted: list[dict] = []

    def fetch_source_feed_registry(self, *, feed_keys=None):
        return [row for row in self.rows if not feed_keys or row["feed_key"] in feed_keys]

    def upsert_source_feed_registry_rows(self, rows):
        self.upserted.extend(rows)
        return len(rows)


class RegisterMissingFeedsTest(unittest.TestCase):
    def test_inserts_only_feeds_the_registry_lacks(self) -> None:
        storage = RegistryFake(existing=["old_teamtailor"])
        added = register_missing_feeds(storage, [_feed("old_teamtailor"), _feed("new_teamtailor")])
        self.assertEqual(added, 1)
        self.assertEqual([row["feed_key"] for row in storage.upserted], ["new_teamtailor"])
        self.assertEqual(storage.upserted[0]["quality_band"], "verified")

    def test_leaves_existing_rows_untouched(self) -> None:
        storage = RegistryFake(existing=["old_teamtailor"])
        self.assertEqual(register_missing_feeds(storage, [_feed("old_teamtailor")]), 0)
        self.assertEqual(storage.upserted, [])


class PermanentDbErrorTest(unittest.TestCase):
    def test_foreign_key_violation_is_permanent(self) -> None:
        exc = Exception({"message": "violates foreign key constraint", "code": "23503", "details": "Key ..."})
        self.assertTrue(is_permanent_db_error(exc))

    def test_network_error_is_not_permanent(self) -> None:
        self.assertFalse(is_permanent_db_error(TimeoutError("read timed out")))

    def test_backoff_does_not_retry_permanent_errors(self) -> None:
        calls = []

        def op():
            calls.append(1)
            raise Exception({"message": "fk", "code": "23503"})

        with patch("pipeline.retry_utils.time.sleep") as sleep:
            with self.assertRaises(Exception):
                run_with_backoff(op, retries=5, should_retry=lambda exc: not is_permanent_db_error(exc))
        self.assertEqual(len(calls), 1)
        sleep.assert_not_called()


if __name__ == "__main__":
    unittest.main()
