import json
import unittest
from pathlib import Path

from pipeline.ingest import IngestionPipeline
from pipeline.places import places_in, same_place

CASES = json.loads((Path(__file__).parent / "fixtures" / "same_place.json").read_text(encoding="utf-8"))


class PlacesTests(unittest.TestCase):
    def test_places_in(self) -> None:
        for text, expected in CASES["places"]:
            with self.subTest(text=text):
                self.assertEqual(places_in(text), expected)

    def test_same_place(self) -> None:
        for expected, pairs in ((True, CASES["same"]), (False, CASES["different"])):
            for left, right in pairs:
                with self.subTest(left=left, right=right):
                    self.assertIs(same_place(left, right), expected)
                    self.assertIs(same_place(right, left), expected)


class AtsDuplicateTests(unittest.TestCase):
    @staticmethod
    def _duplicate(ad: dict, own: dict) -> bool:
        base = {"company_canonical": "qliro", "headline": "Software Engineer - Checkout"}
        return IngestionPipeline._is_ats_duplicate({**base, **ad}, [{**base, **own}])

    def test_same_city_written_in_two_ways(self) -> None:
        ad = {"municipality": "Stockholm", "region": "Stockholms län"}
        self.assertTrue(self._duplicate(ad, {"municipality": "Stockholm, SE", "region": "Stockholm, SE"}))
        self.assertTrue(self._duplicate(ad, {"municipality": None, "region": "Stockholm, SE"}))
        self.assertFalse(self._duplicate(ad, {"municipality": "Göteborg, SE", "region": "Göteborg, SE"}))

    def test_another_level_is_another_job(self) -> None:
        ad = {"municipality": "Stockholm", "headline": "Machine Learning Engineer"}
        own = {"municipality": "Stockholm, SE", "headline": "Senior Machine Learning Engineer"}
        self.assertFalse(self._duplicate(ad, own))
        self.assertFalse(self._duplicate({**ad, "headline": "Junior Machine Learning Engineer"}, {**own, "headline": ad["headline"]}))


if __name__ == "__main__":
    unittest.main()
