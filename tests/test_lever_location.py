"""Lever's own ?location= filter takes one exact place: only use it for single-place feeds."""
from __future__ import annotations

import unittest
from typing import Any
from unittest import mock

from pipeline.sources import lever
from pipeline.sources.base import CompanyFeed


def _feed(filters: tuple[str, ...]) -> CompanyFeed:
    return CompanyFeed("veo_lever", "lever", "veo", "veo", "Veo", True, 50, filters, ("engineer",))


class _Response:
    status_code = 200

    def json(self) -> Any:
        return [{"id": "1", "text": "Software Engineer", "categories": {"location": "Copenhagen Office"},
                 "hostedUrl": "https://jobs.lever.co/veo/1", "descriptionPlain": "Build", "createdAt": 1764000000000}]


class LeverLocationTests(unittest.TestCase):
    def _params(self, filters: tuple[str, ...]) -> dict[str, Any]:
        seen: dict[str, Any] = {}

        def fake_get(url: str, params: dict[str, Any] | None = None, **_: Any) -> _Response:
            seen.update(params or {})
            return _Response()

        with mock.patch.object(lever.requests, "get", fake_get):
            result = lever.fetch_lever_jobs(_feed(filters), timeout_seconds=5, max_rows=10)
        seen["_rows"] = len(result.rows)
        return seen

    def test_nordic_feed_does_not_ask_lever_to_filter(self) -> None:
        params = self._params(("Sweden", "Denmark", "Norway", "Finland"))
        self.assertNotIn("location", params)
        self.assertEqual(params["_rows"], 1)

    def test_feed_outside_the_nordics_does_not_ask_lever_to_filter(self) -> None:
        # Paris, London and Berlin are all "XX"; sending ?location=Paris would hide London and Berlin.
        params = self._params(("Paris", "London", "Berlin"))
        self.assertNotIn("location", params)
        self.assertEqual(params["_rows"], 0)  # Copenhagen is outside these filters

    def test_city_feed_still_uses_the_server_filter(self) -> None:
        self.assertEqual(self._params(("Stockholm", "Sweden"))["location"], "Stockholm")


if __name__ == "__main__":
    unittest.main()
