from __future__ import annotations

import unittest

from pipeline.sources.base import matches_any_keyword, matches_location
from unittest.mock import patch

from pipeline.sources.base import CompanyFeed
from pipeline.sources.smartrecruiters import fetch_smartrecruiters_jobs, smartrecruiters_location_text

CITY_LIST = ("Stockholm", "Sweden", "Gothenburg", "Malmö")


class SwedenLocationTests(unittest.TestCase):
    def test_sweden_in_the_list_matches_any_swedish_county(self) -> None:
        for text in ("Jönköping Jonkoping County", "Trollhättan Västra Götaland County", "Karlskrona Blekinge län"):
            with self.subTest(text=text):
                self.assertTrue(matches_location(text, CITY_LIST))

    def test_sweden_in_the_list_matches_swedish_towns(self) -> None:
        for text in ("Åmål", "Örnsköldsvik", "Jönköping", "Trollhättan"):
            with self.subTest(text=text):
                self.assertTrue(matches_location(text, CITY_LIST))

    def test_foreign_locations_still_filtered_out(self) -> None:
        for text in ("London, United Kingdom", "Berlin Germany", "New York"):
            with self.subTest(text=text):
                self.assertFalse(matches_location(text, CITY_LIST))

    def test_city_only_lists_stay_strict(self) -> None:
        self.assertFalse(matches_location("Jönköping", ("Stockholm",)))

    def test_smartrecruiters_location_includes_the_country(self) -> None:
        text = smartrecruiters_location_text({"city": "Jönköping", "region": "Jonkoping County", "country": "se"})
        self.assertIn("Sweden", text)
        self.assertTrue(matches_location(text, ("Stockholm", "Sweden")))


class SwedishCompoundKeywordTests(unittest.TestCase):
    def test_long_keywords_match_inside_swedish_compounds(self) -> None:
        for title in ("Embeddedutvecklare till AFRY i Jönköping", "Javautvecklare", "Mjukvaruutvecklare inom fordon"):
            with self.subTest(title=title):
                self.assertTrue(matches_any_keyword(title, ("utvecklare", "embedded")))

    def test_short_keywords_stay_whole_word(self) -> None:
        self.assertFalse(matches_any_keyword("Kvalitetsansvarig", ("it",)))
        self.assertTrue(matches_any_keyword("IT-tekniker", ("it",)))


class SmartRecruitersFetchTests(unittest.TestCase):
    def test_fetch_keeps_a_jonkoping_job_and_fills_city_fields(self) -> None:
        feed = CompanyFeed(
            feed_key="afry_smartrecruiters",
            provider="smartrecruiters",
            slug_or_url="afry",
            company_canonical="afry",
            display_name="AFRY",
            enabled=True,
            priority=1,
            location_filters=("Stockholm", "Sweden"),
            keywords_any=("utvecklare",),
        )
        payload = {
            "totalFound": 1,
            "content": [
                {
                    "id": "744000",
                    "name": "Embeddedutvecklare till AFRY i Jönköping",
                    "location": {"city": "Jönköping", "region": "Jonkoping County", "country": "se"},
                    "releasedDate": "2026-12-08T10:00:00.000Z",
                }
            ],
        }
        with patch(
            "pipeline.sources.smartrecruiters._request_smartrecruiters_json",
            return_value=(payload, 200, "https://api.smartrecruiters.com/v1/companies/afry/postings"),
        ):
            result = fetch_smartrecruiters_jobs(feed, timeout_seconds=5, max_rows=10, max_http=1)
        self.assertEqual(len(result.rows), 1)
        self.assertEqual(result.rows[0]["workplace_address"]["municipality"], "Jönköping")


class SmartRecruitersCountryTests(unittest.TestCase):
    def test_sweden_feeds_ask_smartrecruiters_for_swedish_postings_only(self) -> None:
        from pipeline.sources import smartrecruiters

        feed = CompanyFeed(
            feed_key="hm_group_smartrecruiters",
            provider="smartrecruiters",
            slug_or_url="HMGroup",
            company_canonical="hm",
            display_name="H&M Group",
            enabled=True,
            priority=50,
            location_filters=("Stockholm", "Sweden"),
            keywords_any=("developer",),
        )

        class _Resp:
            status_code = 200
            url = "https://api.smartrecruiters.com/v1/companies/HMGroup/postings"

            def json(self):
                return {"totalFound": 0, "content": []}

        with patch("pipeline.sources.smartrecruiters.requests.get", return_value=_Resp()) as get:
            smartrecruiters._request_smartrecruiters_json(feed, timeout_seconds=5, limit=100, offset=0)
        self.assertEqual(get.call_args.kwargs["params"].get("country"), "se")


if __name__ == "__main__":
    unittest.main()
