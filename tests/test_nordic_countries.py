"""Nordic scope (2026-12-09): feeds may keep jobs in Denmark, Norway and Finland, and every
job carries a country:<code> reason code (SE, DK, NO, FI, or XX for anywhere else)."""
from __future__ import annotations

import unittest

from pipeline.sources.base import country_of_location, matches_location


class CountryOfLocationTests(unittest.TestCase):
    def test_swedish_towns(self) -> None:
        for text in ("Stockholm", "Göteborg, Sweden", "Remote - Sweden", "Ängelholm"):
            with self.subTest(text=text):
                self.assertEqual(country_of_location(text), "SE")

    def test_danish_places_including_danish_letters(self) -> None:
        for text in ("Copenhagen, Denmark", "København", "Aarhus", "Odense C", "Vedbæk, Denmark"):
            with self.subTest(text=text):
                self.assertEqual(country_of_location(text), "DK")

    def test_norwegian_places(self) -> None:
        for text in ("Oslo", "Trondheim, Norway", "Bærum", "Stavanger", "Fornebu"):
            with self.subTest(text=text):
                self.assertEqual(country_of_location(text), "NO")

    def test_finnish_places(self) -> None:
        for text in ("Helsinki", "Espoo, Finland", "Tampere", "Oulu", "Remote, Suomi"):
            with self.subTest(text=text):
                self.assertEqual(country_of_location(text), "FI")

    def test_elsewhere_is_abroad(self) -> None:
        for text in ("London, UK", "Berlin", "Remote - Europe", "Paris, France"):
            with self.subTest(text=text):
                self.assertEqual(country_of_location(text), "XX")

    def test_empty_is_unknown(self) -> None:
        self.assertIsNone(country_of_location(""))

    def test_a_job_listing_several_countries_counts_as_the_highest_priority(self) -> None:
        self.assertEqual(country_of_location("Helsinki, Finland; Stockholm, Sweden"), "SE")


class NordicFeedFilterTests(unittest.TestCase):
    def test_country_filters_keep_any_town_in_that_country(self) -> None:
        filters = ("Sweden", "Denmark", "Norway", "Finland")
        for text in ("Aarhus", "Trondheim", "Espoo", "Lund"):
            with self.subTest(text=text):
                self.assertTrue(matches_location(text, filters))

    def test_country_filters_still_drop_elsewhere(self) -> None:
        self.assertFalse(matches_location("London, UK", ("Sweden", "Denmark", "Norway", "Finland")))

    def test_sweden_only_feed_still_drops_denmark(self) -> None:
        self.assertFalse(matches_location("Copenhagen, Denmark", ("Stockholm", "Sweden")))


class JobCountryCodeTests(unittest.TestCase):
    def test_jobtech_jobs_are_swedish(self) -> None:
        from pipeline.sources.base import country_code_for_job

        self.assertEqual(country_code_for_job({"source_kind": "jobtech", "municipality": None}), "SE")

    def test_company_jobs_use_their_location(self) -> None:
        from pipeline.sources.base import country_code_for_job

        self.assertEqual(country_code_for_job({"source_kind": "direct_company_ats", "municipality": "Espoo, Finland"}), "FI")
        self.assertEqual(country_code_for_job({"source_kind": "direct_company_ats", "region": "London"}), "XX")
        self.assertIsNone(country_code_for_job({"source_kind": "direct_company_ats"}))

    def test_unknown_swedish_town_from_a_sweden_only_feed_is_swedish(self) -> None:
        from pipeline.sources.base import country_code_for_job

        job = {"source_kind": "direct_company_ats", "municipality": "Bromma - Gustavslundsvägen 42"}
        self.assertEqual(country_code_for_job(job, feed_filters=("Stockholm", "Sweden")), "SE")
        self.assertEqual(country_code_for_job({**job, "municipality": "Tranås"}, feed_filters=("Sweden",)), "SE")

    def test_trailing_country_code_and_town_filters(self) -> None:
        from pipeline.sources.base import country_code_for_job, country_of_location

        self.assertEqual(country_of_location("Boden, Boden, SE"), "SE")
        self.assertEqual(country_of_location("Aarhus Midt, DK"), "DK")
        job = {"source_kind": "direct_company_ats", "municipality": "Arboga"}
        self.assertEqual(country_code_for_job(job, feed_filters=("Stockholm", "Sweden", "Boden", "Luleå")), "SE")

    def test_nordic_feed_keeps_the_location_country(self) -> None:
        from pipeline.sources.base import country_code_for_job

        nordic = ("Sweden", "Denmark", "Norway", "Finland")
        self.assertEqual(country_code_for_job({"source_kind": "direct_company_ats", "municipality": "Oslo"}, feed_filters=nordic), "NO")
        self.assertEqual(country_code_for_job({"source_kind": "direct_company_ats", "municipality": "Paris"}, feed_filters=nordic), "XX")

    def test_classified_feed_rows_use_their_feed_filters(self) -> None:
        from pipeline.ingest import IngestionPipeline
        from tests.test_junior_first import _profile

        pipeline = IngestionPipeline.__new__(IngestionPipeline)
        pipeline.profile = _profile()
        pipeline.store_raw_json = False
        pipeline._feed_filter_cache = {"bosch_workday": ("Sweden",)}
        row, _tags = pipeline._classify_and_prepare(
            {
                "id": "x2",
                "headline": "Software Developer",
                "description": "C++",
                "source_name": "workday",
                "source_feed_key": "bosch_workday",
                "workplace_address": {"municipality": "Tranås"},
                "employer": {"name": "Bosch"},
            }
        )
        self.assertIn("country:SE", row["reason_codes"])

    def test_classified_rows_carry_the_country_code(self) -> None:
        from pipeline.ingest import IngestionPipeline

        pipeline = IngestionPipeline.__new__(IngestionPipeline)
        from tests.test_junior_first import _profile

        pipeline.profile = _profile()
        pipeline.store_raw_json = False
        row, _tags = pipeline._classify_and_prepare(
            {
                "id": "x1",
                "headline": "Software Engineer",
                "description": "Python",
                "source_name": "lever",
                "workplace_address": {"municipality": "Oslo"},
                "employer": {"name": "Example AS"},
            }
        )
        self.assertIn("country:NO", row["reason_codes"])


if __name__ == "__main__":
    unittest.main()
