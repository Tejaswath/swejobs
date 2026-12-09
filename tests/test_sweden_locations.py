from __future__ import annotations

import unittest

from pipeline.sources.base import matches_location
from pipeline.sources.smartrecruiters import smartrecruiters_location_text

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


if __name__ == "__main__":
    unittest.main()
