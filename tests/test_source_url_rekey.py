from __future__ import annotations

import unittest

from pipeline.ingest import _source_url_match_action

JOBTECH = {"source_kind": "jobtech", "source_provider": None, "source_company_key": None, "employer_name": "Acme AB", "is_active": True}
ATS = {"source_kind": "direct_company_ats", "source_provider": "teamtailor", "source_company_key": "acme", "employer_name": "Acme AB", "is_active": True}


class SourceUrlMatchTests(unittest.TestCase):
    def test_same_source_and_employer_updates_the_row(self) -> None:
        self.assertEqual(_source_url_match_action(JOBTECH, dict(JOBTECH)), "reuse")
        self.assertEqual(_source_url_match_action(ATS, dict(ATS)), "reuse")

    def test_another_employer_cannot_take_over_a_row(self) -> None:
        other = {**JOBTECH, "employer_name": "Evil Recruiting AB"}
        self.assertEqual(_source_url_match_action(JOBTECH, other), "skip")
        self.assertEqual(_source_url_match_action(ATS, other), "skip")

    def test_company_feed_supersedes_the_aggregator_copy(self) -> None:
        self.assertEqual(_source_url_match_action(JOBTECH, ATS), "reuse")

    def test_aggregator_copy_does_not_overwrite_the_company_feed(self) -> None:
        self.assertEqual(_source_url_match_action(ATS, JOBTECH), "skip")

    def test_another_company_feed_cannot_overwrite(self) -> None:
        other = {**ATS, "source_company_key": "rival", "source_provider": "html_fallback"}
        self.assertEqual(_source_url_match_action(ATS, other), "skip")

    def test_inactive_row_from_another_source_is_left_alone(self) -> None:
        self.assertEqual(_source_url_match_action({**ATS, "is_active": False}, JOBTECH), "new")
