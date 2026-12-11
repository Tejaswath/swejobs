"""Facts read from the ad's own text: requirements written with &nbsp;, years as a range, and the stated deadline."""
from __future__ import annotations

import unittest
from datetime import date
from typing import Any
from unittest import mock

from pipeline.ad_facts import ad_deadline, normalize_ad_text
from pipeline.classify import classify_job
from pipeline.sources import arbeitnow
from tests.test_arbeitnow_source import ArbeitnowPipelineTests, _ad
from tests.test_junior_first import _profile

HEATHROW = (
    "<p><strong><em>*This opportunity is hybrid in Heathrow. Please apply only if you are happy to commute.</em></strong></p>"
    "<ul><li>1+&nbsp;years&nbsp;experience&nbsp;in&nbsp;<strong>C++&nbsp;or&nbsp;Java&nbsp;or&nbsp;Python</strong></li>"
    "<li><strong>The&nbsp;right&nbsp;to&nbsp;work&nbsp;in&nbsp;the&nbsp;UK</strong>&nbsp;<strong>without&nbsp;visa&nbsp;sponsorship.</strong></li></ul>"
)


def _classify(description: str, headline: str = "Software Engineer") -> Any:
    return classify_job({"headline": headline, "description": description, "employer_name": "Example AB", "source_name": "jobtech"}, _profile())


class NormalizeTextTests(unittest.TestCase):
    def test_entities_tags_and_odd_spaces_become_plain_words(self) -> None:
        self.assertEqual(normalize_ad_text("<b>right&nbsp;to work</b> &amp; more"), "right to work & more")


class HtmlAdTests(unittest.TestCase):
    def test_no_sponsorship_written_with_nbsp_is_read(self) -> None:
        codes = _classify(HEATHROW, "Software Developer, London, Heathrow UK").reason_codes
        self.assertIn("visa:no", codes)
        self.assertNotIn("visa:sponsor", codes)

    def test_years_as_a_range_with_words_between(self) -> None:
        self.assertEqual(_classify("Requirements 6–10 years of relevant SAP domain experience.").years_required_min, 6)
        self.assertEqual(_classify("We want 3 - 5 years of hands-on backend experience.").years_required_min, 3)

    def test_years_of_something_else_is_not_experience(self) -> None:
        text = "up to approximately 2–3 years of professional work and a degree"
        self.assertIsNone(_classify(text).years_required_min)


class ArbeitnowCountryTests(unittest.TestCase):
    _pipeline = ArbeitnowPipelineTests._pipeline

    def test_an_arbeitnow_ad_without_a_location_is_abroad_and_must_pass_the_abroad_gate(self) -> None:
        row = arbeitnow.ad_to_row(_ad("h", "Software Developer, London, Heathrow UK", location="", description=HEATHROW))
        fake = arbeitnow.ArbeitnowResult(rows=[row], http_requests=1)
        pipeline = self._pipeline()
        with mock.patch("pipeline.ingest.fetch_arbeitnow_jobs", return_value=fake):
            pipeline.run_arbeitnow_once(max_keep=20)
        self.assertEqual(pipeline.persisted, [])

    def test_a_located_nordic_title_still_counts_as_nordic(self) -> None:
        row = arbeitnow.ad_to_row(_ad("s", "Junior Developer, Stockholm", location=""))
        job, _ = self._pipeline()._classify_and_prepare(row)
        self.assertIn("country:SE", job["reason_codes"])


class DeadlineTests(unittest.TestCase):
    published = date(2026, 12, 11)

    def test_reads_the_deadline_the_ad_states(self) -> None:
        cases = {
            "Application deadline: January 3rd. We review on an ongoing basis.": date(2027, 1, 3),
            "Apply no later than 15 January 2027.": date(2027, 1, 15),
            "Last day to apply is 20 Dec.": date(2026, 12, 20),
            "Sista ansökningsdag: 2027-01-31": date(2027, 1, 31),
            "Ansök senast den 5 februari.": date(2027, 2, 5),
            "Deadline for applications is 1st of February": date(2027, 2, 1),
        }
        for text, expected in cases.items():
            with self.subTest(text=text):
                self.assertEqual(ad_deadline(text, self.published), expected)

    def test_ignores_dates_that_are_not_a_deadline_or_make_no_sense(self) -> None:
        for text in ("Start date: January 3rd.", "Founded on 3 January 1998.", "Application deadline: soon", "Application deadline: February 30th"):
            with self.subTest(text=text):
                self.assertIsNone(ad_deadline(text, self.published))


class DeadlineConflictTests(unittest.TestCase):
    _pipeline = ArbeitnowPipelineTests._pipeline

    def _row(self, description: str, deadline: str | None) -> dict[str, Any]:
        return {
            "id": "jobtech:31842065",
            "headline": "Junior Robotics & Automation Engineer",
            "description": description,
            "employer_name": "Stiftelsen Chalmers Industriteknik",
            "source_name": "jobtech",
            "source_kind": "jobtech",
            "source_url": "https://example.teamtailor.com/jobs/1",
            "publication_date": "2026-12-11T13:12:26+00:00",
            "application_deadline": deadline,
            "workplace_address": {"municipality": "Göteborg"},
        }

    def test_the_earlier_date_wins_and_the_other_is_kept_as_a_note(self) -> None:
        job, _ = self._pipeline()._classify_and_prepare(self._row("Python and robotics. Application deadline: January 3rd.", "2027-06-09"))
        self.assertEqual(str(job["application_deadline"])[:10], "2027-01-03")
        self.assertIn("deadline:listed:2027-06-09", job["reason_codes"])

    def test_an_ad_date_fills_a_missing_deadline_without_a_note(self) -> None:
        job, _ = self._pipeline()._classify_and_prepare(self._row("Apply by 20 December.", None))
        self.assertEqual(str(job["application_deadline"])[:10], "2026-12-20")
        self.assertFalse([code for code in job["reason_codes"] if code.startswith("deadline:")])

    def test_matching_or_absent_dates_change_nothing(self) -> None:
        job, _ = self._pipeline()._classify_and_prepare(self._row("Application deadline: June 9th 2027.", "2027-06-09"))
        self.assertEqual(str(job["application_deadline"])[:10], "2027-06-09")
        self.assertFalse([code for code in job["reason_codes"] if code.startswith("deadline:")])
        job, _ = self._pipeline()._classify_and_prepare(self._row("No date mentioned.", "2027-06-09"))
        self.assertEqual(str(job["application_deadline"])[:10], "2027-06-09")


    def test_reclassify_keeps_the_note_after_the_earlier_date_was_stored(self) -> None:
        from pipeline.ingest import IngestionPipeline

        stored = {**self._row("Python and robotics. Application deadline: January 3rd.", "2027-01-03"),
                  "published_at": "2026-12-11T13:12:26+00:00",
                  "reason_codes": ["fresh_post", "deadline:listed:2027-06-09"]}
        record = IngestionPipeline._build_reclassify_fallback_record(stored)
        job, _ = self._pipeline()._classify_and_prepare(record)
        self.assertEqual(str(job["application_deadline"])[:10], "2027-01-03")
        self.assertIn("deadline:listed:2027-06-09", job["reason_codes"])


if __name__ == "__main__":
    unittest.main()
