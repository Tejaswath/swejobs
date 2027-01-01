"""Workday, SmartRecruiters and SuccessFactors list jobs without the ad text, so 145 of 901 relevant jobs were
matched on the title alone (2026-12-29). A few ads per run get their text from the employer's own ad page."""
from __future__ import annotations

import unittest
from typing import Any
from unittest import mock

from pipeline import ad_details
from pipeline.ad_details import detail_request, fill_missing_ad_texts, html_to_text, parse_detail

LONG = "Five years of professional experience with C# and .NET. " * 8


class _Response:
    def __init__(self, status: int = 200, body: Any = None, text: str = "") -> None:
        self.status_code, self._body, self.text = status, body, text

    def json(self) -> Any:
        if self._body is None:
            raise ValueError("no json")
        return self._body


class DetailRequestTests(unittest.TestCase):
    def test_urls_per_provider(self) -> None:
        self.assertEqual(
            detail_request("smartrecruiters", "https://jobs.smartrecruiters.com/afry/744000166675994"),
            "https://api.smartrecruiters.com/v1/companies/afry/postings/744000166675994",
        )
        self.assertEqual(
            detail_request("workday", "https://axis.wd3.myworkdayjobs.com/External_Career_Site/job/Lund/Dev_R-1"),
            "https://axis.wd3.myworkdayjobs.com/wday/cxs/axis/External_Career_Site/job/Lund/Dev_R-1",
        )
        self.assertEqual(
            detail_request("workday", "https://axis.wd3.myworkdayjobs.com/en-US/External_Career_Site/job/Lund/Dev_R-1"),
            "https://axis.wd3.myworkdayjobs.com/wday/cxs/axis/External_Career_Site/job/Lund/Dev_R-1",
        )
        self.assertEqual(detail_request("jobs2web", "https://jobs.scania.com/job/x/1/"), "https://jobs.scania.com/job/x/1/")

    def test_a_link_to_another_site_is_never_fetched(self) -> None:
        self.assertIsNone(detail_request("smartrecruiters", "https://evil.example/afry/1"))
        self.assertIsNone(detail_request("workday", "http://169.254.169.254/latest/job/x"))
        self.assertIsNone(detail_request("workday", "https://axis.wd3.myworkdayjobs.com.evil.example/s/job/x"))
        self.assertIsNone(detail_request("jobs2web", "http://localhost/job/1"))
        self.assertIsNone(detail_request("greenhouse", "https://boards.greenhouse.io/x/jobs/1"))


class ParseDetailTests(unittest.TestCase):
    def test_smartrecruiters_keeps_the_sections_and_puts_the_company_last(self) -> None:
        body = {"active": True, "jobAd": {"sections": {
            "companyDescription": {"title": "Company", "text": "<p>We are AFRY</p>"},
            "jobDescription": {"title": "Job", "text": "<p>Build tools</p>"},
            "qualifications": {"title": "Qualifications", "text": "<ul><li>Python</li><li>Git</li></ul>"}}}}
        text, closed = parse_detail("smartrecruiters", _Response(body=body))
        self.assertFalse(closed)
        self.assertEqual(text, "Job\nBuild tools\n\nQualifications\n- Python\n- Git\n\nCompany\nWe are AFRY")

    def test_smartrecruiters_closed_posting(self) -> None:
        self.assertEqual(parse_detail("smartrecruiters", _Response(body={"active": False})), ("", True))
        self.assertEqual(parse_detail("smartrecruiters", _Response(status=404)), ("", True))

    def test_workday(self) -> None:
        body = {"jobPostingInfo": {"jobDescription": "<h2>Role</h2><p>Work with Java &amp; Kafka</p>"}}
        self.assertEqual(parse_detail("workday", _Response(body=body)), ("Role\nWork with Java & Kafka", False))

    def test_workday_says_an_ad_is_gone_with_its_own_permission_error(self) -> None:
        # Live 2027-01-02: five ads no longer listed by Telia, Accenture and Saab all answered this.
        gone = _Response(status=403, body={"errorCode": "S22", "httpStatus": 403, "message": "permission denied"})
        self.assertEqual(parse_detail("workday", gone), ("", True))

    def test_a_blocked_workday_request_does_not_close_the_job(self) -> None:
        self.assertEqual(parse_detail("workday", _Response(status=403, body={"message": "blocked"})), ("", False))
        self.assertEqual(parse_detail("workday", _Response(status=403, text="<html>Just a moment</html>")), ("", False))
        self.assertEqual(parse_detail("workday", _Response(status=429, body={"errorCode": "S22"})), ("", False))

    def test_a_missing_workday_page_does_not_close_the_job(self) -> None:
        self.assertEqual(parse_detail("workday", _Response(status=404)), ("", False))

    def test_jobs2web_reads_past_nested_spans(self) -> None:
        page = ('<span itemprop="description" class="jobdescription"><p><span>First</span> part</p>'
                "<p>Second <span>part</span></p></span><span>Footer</span>")
        self.assertEqual(parse_detail("jobs2web", _Response(text=page)), ("First part\nSecond part", False))

    def test_jobs2web_filled_position_is_closed(self) -> None:
        page = '<div class="jobDisplay"><div class="job"><b>Sorry, this position has been filled.</b></div></div>'
        self.assertEqual(parse_detail("jobs2web", _Response(text=page)), ("", True))

    def test_html_to_text_drops_scripts(self) -> None:
        self.assertEqual(html_to_text("<p>A</p><script>alert(1)</script><p>B</p>"), "A\nB")


class FakeStorage:
    def __init__(self, rows: list[dict[str, Any]]) -> None:
        self.rows, self.state = rows, {}
        self.saved: list[dict[str, Any]] = []
        self.closed: list[int] = []

    def get_ingestion_state(self, keys: list[str]) -> dict[str, str]:
        return {k: self.state[k] for k in keys if k in self.state}

    def upsert_ingestion_state(self, values: dict[str, str]) -> None:
        self.state.update(values)

    def fetch_active_ads_without_text(self, *, provider: str, after_id: int, limit: int) -> list[dict[str, Any]]:
        return [r for r in self.rows if r["source_provider"] == provider and r["id"] > after_id][:limit]

    def fetch_active_ads_with_text(self, *, provider: str, limit: int = 500) -> list[dict[str, Any]]:
        return [r for r in self.rows if r["source_provider"] == provider and r["id"] not in self.closed][:limit]

    def persist_batch(self, *, jobs: list, tags_by_job_id: dict, events: list) -> None:
        self.saved.extend(jobs)

    def deactivate_jobs(self, ids: list[int], *, removed_at: str) -> int:
        self.closed.extend(ids)
        return len(ids)

    def insert_job_events(self, events: list) -> None:
        pass


class FakePipeline:
    def __init__(self, storage: FakeStorage) -> None:
        self.storage = storage

    def _build_reclassify_fallback_record(self, row: dict[str, Any]) -> dict[str, Any]:
        return dict(row)

    def _classify_and_prepare(self, raw: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
        return dict(raw), ["c#"]


def _row(i: int, provider: str = "smartrecruiters") -> dict[str, Any]:
    url = {"smartrecruiters": f"https://jobs.smartrecruiters.com/afry/{i}",
           "workday": f"https://axis.wd3.myworkdayjobs.com/Site/job/x/{i}"}[provider]
    return {"id": i, "source_provider": provider, "source_url": url, "description": "", "payload_hash": "h"}


def _ad(text: str = LONG) -> _Response:
    return _Response(body={"active": True, "jobAd": {"sections": {"jobDescription": {"text": text}}}})


class FillTests(unittest.TestCase):
    def test_saves_text_and_takes_closed_ads_down(self) -> None:
        storage = FakeStorage([_row(1), _row(2)])
        get = lambda url, **_: _ad() if url.endswith("/1") else _Response(body={"active": False})  # noqa: E731
        report = fill_missing_ad_texts(FakePipeline(storage), get=get)
        self.assertEqual([j["id"] for j in storage.saved], [1])
        self.assertIn("C# and .NET", storage.saved[0]["description"])
        self.assertEqual(storage.closed, [2])
        self.assertEqual((report["filled"], report["closed"]), (1, 1))

    def test_moves_on_so_one_bad_ad_cannot_block_the_rest(self) -> None:
        storage = FakeStorage([_row(1), _row(2), _row(3)])
        seen: list[str] = []

        def get(url: str, **_: Any) -> _Response:
            seen.append(url[-1])
            return _Response(status=500)

        with mock.patch.dict(ad_details.PER_RUN, {"smartrecruiters": 2, "jobs2web": 0, "workday": 0}):
            for _ in range(3):
                fill_missing_ad_texts(FakePipeline(storage), get=get)
        self.assertEqual(seen, ["1", "2", "3", "1", "2"])
        self.assertEqual(storage.saved, [])

    def test_a_rate_limited_company_is_skipped_and_the_others_go_on(self) -> None:
        rows = [_row(1, "workday"), _row(2, "workday"), {**_row(3, "workday"), "source_url": "https://saab.wd116.myworkdayjobs.com/Site/job/x/3"}]
        storage = FakeStorage(rows)
        calls: list[str] = []

        def get(url: str, **_: Any) -> _Response:
            calls.append(url)
            if "axis" in url:
                return _Response(status=429)
            return _Response(body={"jobPostingInfo": {"jobDescription": LONG}})

        with mock.patch.object(ad_details, "_pace_workday", lambda: None):
            report = fill_missing_ad_texts(FakePipeline(storage), get=get)
        self.assertEqual(len(calls), 2)
        self.assertEqual(report["rate_limited"], ["axis.wd3.myworkdayjobs.com"])
        self.assertEqual([job["id"] for job in storage.saved], [3])



class TakenDownWorkdayAdTests(unittest.TestCase):
    """Axis, Telia and Accenture rarely let an import read their whole list, so their closed ads stayed open."""

    GONE = _Response(status=403, body={"errorCode": "S22"})
    OPEN = _Response(body={"jobPostingInfo": {"jobDescription": LONG}})

    def _run(self, storage: FakeStorage, answer: Any, limit: int = 10) -> tuple[dict[str, Any], list[int]]:
        asked: list[int] = []

        def get(url: str) -> _Response:
            asked.append(int(url.rsplit("/", 1)[1]))
            return answer(asked[-1])

        with mock.patch.object(ad_details, "_pace_workday", lambda: None):
            report = ad_details.close_taken_down_workday_ads(FakePipeline(storage), limit=limit, get=get)
        return report, asked

    def test_closes_only_the_ads_workday_took_down(self) -> None:
        storage = FakeStorage([_row(i, "workday") for i in (1, 2, 3)])
        report, _ = self._run(storage, lambda i: self.GONE if i == 2 else self.OPEN)
        self.assertEqual(storage.closed, [2])
        self.assertEqual((report["checked"], report["closed"]), (3, 1))
        self.assertEqual(storage.saved, [])

    def test_goes_round_so_every_ad_gets_its_turn(self) -> None:
        storage = FakeStorage([_row(i, "workday") for i in (1, 2, 3)])
        self.assertEqual(self._run(storage, lambda _: self.OPEN, limit=2)[1], [1, 2])
        self.assertEqual(self._run(storage, lambda _: self.OPEN, limit=2)[1], [3, 1])

    def test_a_refusal_closes_nothing_and_the_next_run_starts_with_another_ad(self) -> None:
        other = {**_row(2, "workday"), "source_url": "https://saab.wd116.myworkdayjobs.com/Site/job/x/2"}
        storage = FakeStorage([_row(1, "workday"), other, _row(3, "workday")])
        report, asked = self._run(storage, lambda _: _Response(status=429))
        self.assertEqual((asked, storage.closed, report["checked"]), ([1, 2], [], 0))
        self.assertEqual(self._run(storage, lambda _: _Response(status=429))[1][0], 2)

    def test_a_refused_call_waits_and_tries_again(self) -> None:
        answers = [_Response(status=429), _Response(status=429), self.OPEN]
        waits: list[float] = []
        with mock.patch.object(ad_details.workday.SESSION, "get", side_effect=answers), mock.patch.object(ad_details.time, "sleep", waits.append):
            self.assertEqual(ad_details._get("workday", "https://axis.wd3.myworkdayjobs.com/x").status_code, 200)
        self.assertEqual(waits, [3, 6])


class RunOrderTests(unittest.TestCase):
    def test_workday_texts_are_read_before_the_company_lists(self) -> None:
        # 29 Dec 2026 to 1 Jan 2027: the lists used up Workday's few allowed calls first, so 22 open roles
        # (Accenture, Axis, Telia) never got their text.
        from pipeline.worker import run_ats_only_cycle

        order: list[Any] = []

        class Pipeline(FakePipeline):
            def maybe_expire_jobs_past_deadline(self) -> dict[str, Any]:
                return {}

            def maybe_translate_jobs(self, **_: Any) -> dict[str, Any]:
                return {}

            def maybe_run_compaction(self, **_: Any) -> dict[str, Any]:
                return {}

            def run_company_feed_cycle(self, **_: Any) -> dict[str, Any]:
                order.append("lists")
                return {}

        def fill(_pipeline: Any, *, limits: dict[str, int]) -> dict[str, Any]:
            order.append(sorted(limits))
            return {}

        with mock.patch("pipeline.worker.fill_missing_ad_texts", fill), mock.patch(
            "pipeline.worker.refresh_skill_tags", lambda _: {}
        ), mock.patch("pipeline.worker.close_taken_down_workday_ads", lambda _: order.append("check") or {}):
            run_ats_only_cycle(Pipeline(FakeStorage([])), max_rows=10, max_http=10)
        self.assertEqual(order, [["workday"], "lists", ["jobs2web", "smartrecruiters"], "check"])

    def test_only_the_named_boards_are_read(self) -> None:
        storage = FakeStorage([_row(1), _row(2)])
        report = fill_missing_ad_texts(FakePipeline(storage), limits={"workday": 4}, get=lambda _: _ad())
        self.assertEqual(report["checked"], 0)

if __name__ == "__main__":
    unittest.main()
