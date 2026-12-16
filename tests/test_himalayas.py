"""Himalayas' free public API: full-time remote roles whose employer can hire someone living in Sweden."""
from __future__ import annotations

import unittest
from typing import Any

from pipeline.sources import himalayas


def _ad(title: str, company: str = "Acme", **overrides: Any) -> dict[str, Any]:
    ad = {
        "title": title,
        "companyName": company,
        "employmentType": "Full Time",
        "seniority": ["Mid-level"],
        "locationRestrictions": ["Sweden", "Germany"],
        "description": "<p>Build <b>APIs</b> in Python.</p>",
        "pubDate": 1797000000,
        "expiryDate": 1798000000,
        "applicationLink": f"https://himalayas.app/companies/{company.lower()}/jobs/{title.lower().replace(' ', '-')}",
        "guid": f"https://himalayas.app/companies/{company.lower()}/jobs/{title.lower().replace(' ', '-')}",
    }
    ad.update(overrides)
    return ad


class _Response:
    def __init__(self, payload: Any) -> None:
        self._payload = payload
        self.status_code = 200

    def raise_for_status(self) -> None:
        return None

    def json(self) -> Any:
        return self._payload


class HimalayasTests(unittest.TestCase):
    def test_row_links_back_and_reads_as_remote_from_sweden(self) -> None:
        row = himalayas.ad_to_row(_ad("Backend Engineer"))
        assert row is not None
        self.assertTrue(row["id"].startswith("himalayas:"))
        self.assertEqual(row["source_url"], "https://himalayas.app/companies/acme/jobs/backend-engineer")
        self.assertEqual(row["source_name"], "himalayas")
        self.assertEqual(row["source_kind"], "public_board")
        self.assertTrue(row["remote_flag"])
        self.assertIn("Sweden", row["workplace_address"]["municipality"])
        self.assertEqual(row["description"], "Build APIs in Python.")
        self.assertTrue(str(row["application_deadline"]).startswith("2026-"))

    def test_contract_gigs_and_ai_training_work_are_dropped(self) -> None:
        self.assertIsNone(himalayas.ad_to_row(_ad("Backend Engineer", employmentType="Contractor")))
        self.assertIsNone(himalayas.ad_to_row(_ad("AI Trainer - Python (Freelance)")))
        self.assertIsNone(himalayas.ad_to_row(_ad("Machine Learning (ML) AI Task Auditor")))
        self.assertIsNone(himalayas.ad_to_row(_ad("Weekend Backend Engineer")))

    def test_roles_that_need_another_language_are_dropped(self) -> None:
        self.assertIsNone(himalayas.ad_to_row(_ad("Full Stack Java / Angular Developer with French")))
        self.assertIsNone(himalayas.ad_to_row(_ad("Dutch Prompt Engineer - Clinical AI")))
        self.assertIsNone(himalayas.ad_to_row(_ad("German-speaking Backend Developer")))
        self.assertIsNotNone(himalayas.ad_to_row(_ad("Backend Engineer (Europe)")))

    def test_fetch_runs_each_query_and_caps_each_company(self) -> None:
        calls: list[dict[str, Any]] = []
        flood = [_ad(f"Software Engineer {i}", company="Canonical") for i in range(6)]

        def fake_get(url: str, params: dict[str, Any], **_: Any) -> _Response:
            calls.append(params)
            return _Response({"jobs": flood + [_ad("Data Engineer", company="Other")]})

        result = himalayas.fetch_himalayas_jobs(queries=("software engineer", "data engineer"), get=fake_get)
        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[0]["country"], "Sweden")
        self.assertEqual(calls[0]["employment_type"], "Full Time")
        self.assertEqual(result.http_requests, 2)
        companies = [row["employer_name"] for row in result.rows]
        self.assertEqual(companies.count("Canonical"), himalayas.MAX_PER_COMPANY)
        self.assertEqual(companies.count("Other"), 1)  # the same ad from two queries is kept once

    def test_a_failed_request_is_reported_not_raised(self) -> None:
        def broken_get(*_: Any, **__: Any) -> _Response:
            raise ConnectionError("down")

        result = himalayas.fetch_himalayas_jobs(queries=("software engineer",), get=broken_get)
        self.assertEqual(result.rows, [])
        self.assertIn("down", result.error or "")


if __name__ == "__main__":
    unittest.main()
