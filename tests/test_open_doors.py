"""Employers who advertised junior software roles in English (scripts/refresh_open_doors.py), and the Swedish
phrasings its first run got wrong."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pipeline.classify import SWEDISH_REQUIRED_PATTERNS, _matches  # noqa: E402
from scripts.refresh_open_doors import early_role, group_employers, is_agency, is_sole_trader  # noqa: E402


def ad(**over):
    base = {"id": "1", "title": "Junior Data Scientist", "employer": "Acme AB", "org": "5560001111", "date": "2026-08-01",
            "city": "Stockholm", "lang": "en", "swedish": False, "restricted": False, "years": 1, "stage": "junior",
            "target": True, "tags": ["python"]}
    return {**base, **over}


class SwedishPhrasingTests(unittest.TestCase):
    def needs(self, text: str) -> bool:
        return _matches(SWEDISH_REQUIRED_PATTERNS, text.lower()) > 0

    def test_phrasings_the_rules_missed(self) -> None:
        for text in (
            "Fluent communication skills in Swedish. Ability to work independently.",
            "Strong communication skills in English and Swedish (both required)",
            "You are fluent in both English and Swedish.",
            "Excellent verbal and written skills in Swedish and English.",
        ):
            self.assertTrue(self.needs(text), text)

    def test_a_plus_is_not_a_requirement(self) -> None:
        for text in (
            "Good communication skills in Swedish is a plus.",
            "Fluent in English. Swedish is meriting but not required.",
            "Strong skills in English; knowledge of Swedish is an advantage.",
            "Fluent in both English and Swedish is a bonus.",
            "Good skills in English. Our office is in a Swedish town.",
        ):
            self.assertFalse(self.needs(text), text)


class EarlyRoleTests(unittest.TestCase):
    def test_what_counts(self) -> None:
        self.assertTrue(early_role(ad()))
        self.assertTrue(early_role(ad(stage="unknown", years=0)))
        for over in ({"swedish": True}, {"restricted": True}, {"lang": "sv"}, {"target": False}, {"years": 3},
                     {"stage": "unknown", "years": None}, {"title": "Senior Developer"}):
            self.assertFalse(early_role(ad(**over)), over)


class GroupTests(unittest.TestCase):
    def test_one_row_per_organisation_newest_name_and_titles_first(self) -> None:
        doors = group_employers([
            ad(id="1", employer="ACME AKTIEBOLAG", date="2026-03-01", title="Junior Developer", city="Lund", tags=["java"]),
            ad(id="2", employer="Acme AB", date="2026-08-01"),
            ad(id="3", stage="senior", years=8, title="Senior Dev"),
        ])
        self.assertEqual(len(doors), 1)
        door = doors[0]
        self.assertEqual((door["name"], door["roles"], door["last"]), ("Acme AB", 2, "2026-08-01"))
        self.assertEqual(door["titles"], ["Junior Data Scientist", "Junior Developer"])
        self.assertEqual(door["cities"], ["Stockholm", "Lund"])
        self.assertEqual(door["skills"], ["java", "python"])
        self.assertNotIn("org", door)

    def test_people_trading_under_their_own_name_are_left_out(self) -> None:
        # A sole trader's organisation number is their personal number: third digit 0 or 1.
        self.assertTrue(is_sole_trader("9001011234"))
        self.assertFalse(is_sole_trader("5560001111"))
        self.assertEqual(group_employers([ad(org="9001011234")]), [])

    def test_agencies_are_marked(self) -> None:
        self.assertTrue(is_agency("Academic Work Sweden AB"))
        self.assertTrue(is_agency("Quattro Bemanning & Rekrytering AB"))
        self.assertFalse(is_agency("Paradox Interactive AB (publ)"))


if __name__ == "__main__":
    unittest.main()
