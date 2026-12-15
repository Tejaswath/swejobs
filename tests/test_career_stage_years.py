"""Stated years outrank the word "junior" in the ad text ("you will mentor junior engineers")."""
from __future__ import annotations

import unittest

from pipeline.classify import _detect_career_stage


def stage(headline: str, text: str, years: int | None) -> str:
    return _detect_career_stage(headline=headline, text=text, years_required_min=years, grad_hits=0, trainee_hits=0)[0]


class CareerStageYearsTests(unittest.TestCase):
    def test_five_years_beats_junior_in_text(self) -> None:
        self.assertEqual(stage("Data Engineer", "5 years of experience. You will mentor junior engineers.", 5), "senior")

    def test_four_years_beats_junior_in_text(self) -> None:
        self.assertEqual(stage("AI Forward Deployed Engineer", "Min 4 years' experience; support junior colleagues", 4), "mid")

    def test_junior_title_still_wins(self) -> None:
        self.assertEqual(stage("Junior Backend Developer", "3 years of experience is a plus", 3), "junior")

    def test_staff_software_engineer_is_senior(self) -> None:
        self.assertEqual(stage("Staff Software Engineer - Platform Org", "Work with junior engineers", None), "senior")

    def test_junior_text_without_years_stays_junior(self) -> None:
        self.assertEqual(stage("Software Engineer", "This is a junior position for recent graduates", None), "junior")


if __name__ == "__main__":
    unittest.main()
