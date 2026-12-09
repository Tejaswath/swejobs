"""NAV Norway feed: token, cursor, candidate filtering and resuming."""
from __future__ import annotations

import unittest
from typing import Any

from pipeline.sources import nav


class _Response:
    def __init__(self, payload: Any = None, text: str = "", status: int = 200) -> None:
        self._payload = payload
        self.text = text
        self.status_code = status

    def json(self) -> Any:
        return self._payload

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            raise RuntimeError(f"http {self.status_code}")


def _item(uuid: str, title: str, status: str = "ACTIVE") -> dict[str, Any]:
    return {"id": uuid, "url": f"/api/v1/feedentry/{uuid}", "title": title, "_feed_entry": {"uuid": uuid, "status": status}}


def _entry(uuid: str, title: str, level1: str = "IT") -> dict[str, Any]:
    return {
        "uuid": uuid,
        "status": "ACTIVE",
        "ad_content": {
            "uuid": uuid,
            "title": title,
            "description": "<p>We build charging software in Python.</p><ul><li>Kubernetes</li></ul>",
            "employer": {"name": "Fount AS", "orgnr": "918347992"},
            "workLocations": [{"country": "NORGE", "city": "BERGEN", "county": "VESTLAND"}],
            "applicationUrl": f"https://example.no/jobs/{uuid}",
            "published": "2026-12-07T09:30:37+01:00",
            "applicationDue": "2026-12-22",
            "occupationCategories": [{"level1": level1, "level2": "Utvikling"}],
            "contactList": [{"name": "Ola Nordmann", "email": "ola@example.no", "phone": "+47 1234"}],
        },
    }


PAGE_1 = {
    "id": "p1",
    "next_id": "p2",
    "items": [
        _item("a", "Software Engineer"),
        _item("b", "Sjåfør"),
        _item("c", "Backend Developer", status="INACTIVE"),
        _item("d", "Data Engineer"),
        _item("e", "Frontend Developer"),
    ],
}
PAGE_2 = {"id": "p2", "next_id": None, "items": [_item("f", "ML Engineer")]}
ENTRIES = {
    "a": _entry("a", "Software Engineer"),
    "d": _entry("d", "Data Engineer", level1="Bygg og anlegg"),
    "e": _entry("e", "Frontend Developer"),
    "f": _entry("f", "ML Engineer"),
}


def _fake_get(calls: list[tuple[str, dict[str, str]]]):
    def get(url: str, headers: dict[str, str] | None = None, timeout: int = 0) -> _Response:
        calls.append((url, dict(headers or {})))
        if url == nav.TOKEN_URL:
            return _Response(text="Current public token for Nav Job Vacancy Feed:\nTOKEN123\n")
        if url.endswith("/api/v1/feed") or url.endswith("/feed/p1"):
            return _Response(PAGE_1)
        if url.endswith("/feed/p2"):
            return _Response(PAGE_2)
        uuid = url.rsplit("/", 1)[-1]
        return _Response(ENTRIES[uuid])

    return get


def title_ok(title: str) -> bool:
    return any(word in title.lower() for word in ("engineer", "developer"))


class NavSourceTests(unittest.TestCase):
    def test_first_run_jumps_to_recent_ads_and_keeps_active_it_candidates(self) -> None:
        calls: list[tuple[str, dict[str, str]]] = []
        result = nav.fetch_nav_jobs(page_id=None, item_index=0, title_ok=title_ok, max_http=25, get=_fake_get(calls))
        self.assertIsNone(result.error)
        self.assertIn("If-Modified-Since", calls[1][1])
        self.assertEqual(calls[1][1]["Authorization"], "Bearer TOKEN123")
        self.assertEqual([row["headline"] for row in result.rows], ["Software Engineer", "Frontend Developer", "ML Engineer"])
        fetched = [url.rsplit("/", 1)[-1] for url, _ in calls if "/feedentry/" in url]
        self.assertEqual(fetched, ["a", "d", "e", "f"])  # never the inactive or non-matching titles
        self.assertEqual((result.page_id, result.item_index), ("p2", 1))

    def test_an_ad_repeated_in_the_feed_is_fetched_once(self) -> None:
        calls: list[tuple[str, dict[str, str]]] = []
        page = {"id": "p1", "next_id": None, "items": [_item("a", "Software Engineer"), _item("a", "Software Engineer")]}

        def get(url: str, headers: dict[str, str] | None = None, timeout: int = 0) -> _Response:
            calls.append((url, {}))
            if url == nav.TOKEN_URL:
                return _Response(text="TOKEN")
            if "/feedentry/" in url:
                return _Response(ENTRIES["a"])
            return _Response(page)

        result = nav.fetch_nav_jobs(page_id=None, item_index=0, title_ok=title_ok, max_http=25, get=get)
        self.assertEqual(len(result.rows), 1)
        self.assertEqual(sum(1 for url, _ in calls if "/feedentry/" in url), 1)

    def test_rows_carry_no_contact_details(self) -> None:
        row = nav.entry_to_row(_entry("a", "Software Engineer"))
        assert row is not None
        flat = repr(row)
        self.assertNotIn("Ola", flat)
        self.assertNotIn("ola@example.no", flat)
        self.assertEqual(row["employer_name"], "Fount AS")
        self.assertEqual(row["workplace_address"]["city"], "Bergen")
        self.assertIn("Norway", row["workplace_address"]["region"])
        self.assertEqual(row["application_deadline"], "2026-12-22")
        self.assertEqual(row["source_kind"], "public_board")
        self.assertIn("Kubernetes", row["description"])

    def test_running_out_of_requests_resumes_at_the_next_candidate(self) -> None:
        calls: list[tuple[str, dict[str, str]]] = []
        # token + page + entry "a" = 3 requests: stops before "d".
        first = nav.fetch_nav_jobs(page_id=None, item_index=0, title_ok=title_ok, max_http=3, get=_fake_get(calls))
        self.assertEqual([row["headline"] for row in first.rows], ["Software Engineer"])
        self.assertEqual((first.page_id, first.item_index), ("p1", 3))
        second = nav.fetch_nav_jobs(
            page_id=first.page_id, item_index=first.item_index, title_ok=title_ok, max_http=25, get=_fake_get([])
        )
        self.assertEqual([row["headline"] for row in second.rows], ["Frontend Developer", "ML Engineer"])

    def test_token_failure_is_reported(self) -> None:
        def get(url: str, **_: Any) -> _Response:
            return _Response(text="", status=503)

        result = nav.fetch_nav_jobs(page_id="p1", item_index=2, title_ok=title_ok, max_http=25, get=get)
        self.assertTrue(result.error and result.error.startswith("token"))
        self.assertEqual((result.page_id, result.item_index), ("p1", 2))
        self.assertEqual(result.rows, [])


if __name__ == "__main__":
    unittest.main()


class NavPipelineTests(unittest.TestCase):
    def _pipeline(self, state: dict[str, str]):
        from pipeline.ingest import IngestionPipeline
        from tests.test_junior_first import _profile

        class Storage:
            def __init__(self) -> None:
                self.state = dict(state)

            def get_ingestion_state(self, keys: list[str]) -> dict[str, str]:
                return {key: self.state[key] for key in keys if key in self.state}

            def upsert_ingestion_state(self, values: dict[str, str]) -> None:
                self.state.update(values)

            def fetch_jobs_by_source_urls(self, urls: list[str]) -> dict[str, Any]:
                return {}

        pipeline = IngestionPipeline.__new__(IngestionPipeline)
        pipeline.profile = _profile()
        pipeline.store_raw_json = False
        pipeline.request_timeout_seconds = 5
        pipeline.storage = Storage()
        pipeline._feed_filter_cache = {}
        pipeline.persisted = []
        pipeline._persist_changed = lambda *, jobs, tags_by_job_id: pipeline.persisted.extend(jobs)
        return pipeline

    def test_keeps_english_building_roles_and_saves_the_cursor(self) -> None:
        from unittest import mock

        english = nav.entry_to_row(_entry("a", "Software Engineer"))
        norwegian = nav.entry_to_row(_entry("e", "Frontend Developer"))
        assert english and norwegian
        norwegian["description"] = "Vi søker en utvikler som vil bygge løsninger for våre kunder i Bergen og jobbe med teamet."
        fake = nav.NavResult(rows=[english, norwegian], page_id="p9", item_index=4, http_requests=3, candidates=2)
        pipeline = self._pipeline({"nav:page_id": "p8", "nav:item_index": "1"})
        with mock.patch("pipeline.ingest.fetch_nav_jobs", return_value=fake) as fetch:
            report = pipeline.run_nav_once(max_http=25)
        self.assertEqual(fetch.call_args.kwargs["page_id"], "p8")
        self.assertEqual(fetch.call_args.kwargs["item_index"], 1)
        self.assertTrue(fetch.call_args.kwargs["title_ok"]("Backend Developer"))
        self.assertFalse(fetch.call_args.kwargs["title_ok"]("Sjåfør"))
        self.assertEqual([job["headline"] for job in pipeline.persisted], ["Software Engineer"])
        self.assertIn("country:NO", pipeline.persisted[0]["reason_codes"])
        self.assertEqual(pipeline.storage.state["nav:page_id"], "p9")
        self.assertEqual(pipeline.storage.state["nav:item_index"], "4")
        self.assertEqual(report["written"], 1)
