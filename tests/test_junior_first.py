"""Seniority, junior signals and relevance, from real titles that were misgraded in production (Dec 2026)."""
from __future__ import annotations

import unittest

from pipeline.classify import classify_job
from tests.test_classify_restrictions import _profile


def _classify(headline: str, description: str, lang: str = "en", occupation: str = ""):
    return classify_job(
        {
            "headline": headline,
            "description": description,
            "occupation_label": occupation,
            "employer_name": "Example AB",
            "lang": lang,
        },
        _profile(),
    )


class SeniorityTests(unittest.TestCase):
    def test_swedish_word_for_experience_is_not_senior(self) -> None:
        result = _classify("Systemutvecklare", "Du har erfarenhet av Java och Spring. Vi erbjuder erfarna kollegor.", lang="sv")
        self.assertNotEqual(result.career_stage, "senior")

    def test_lead_or_expert_in_the_text_is_not_senior(self) -> None:
        result = _classify(
            "Software Engineer - Platform Security",
            "You will lead small initiatives, learn from experienced engineers and become an expert in Go.",
        )
        self.assertNotEqual(result.career_stage, "senior")

    def test_senior_title_stays_senior(self) -> None:
        self.assertEqual(_classify("Senior Software Engineer", "Build services.").career_stage, "senior")

    def test_many_years_required_is_senior(self) -> None:
        result = _classify("Backend Developer", "Minst 5 års erfarenhet av backendutveckling.", lang="sv")
        self.assertEqual(result.career_stage, "senior")


class JuniorSignalTests(unittest.TestCase):
    def test_zero_to_two_years_means_zero(self) -> None:
        self.assertEqual(_classify("Software Developer", "We want 0-2 years of experience.").years_required_min, 0)

    def test_no_experience_required_means_zero(self) -> None:
        for text, lang in (
            ("No prior experience required, we train you.", "en"),
            ("Ingen tidigare erfarenhet krävs.", "sv"),
        ):
            with self.subTest(text=text):
                self.assertEqual(_classify("Software Developer", text, lang=lang).years_required_min, 0)

    def test_one_to_two_years(self) -> None:
        self.assertEqual(_classify("Software Developer", "1-2 years of experience with Python.").years_required_min, 1)

    def test_new_graduates_are_early_career(self) -> None:
        for headline, text, lang in (
            ("Mjukvaruutvecklare", "Du är nyutexaminerad civilingenjör.", "sv"),
            ("Software Engineer", "Ideal for a recent graduate starting their career.", "en"),
            ("Software Engineer, New Grad", "Start your career with us.", "en"),
        ):
            with self.subTest(headline=headline):
                self.assertIn(_classify(headline, text, lang=lang).career_stage, {"graduate", "junior"})


class RelevanceTests(unittest.TestCase):
    def test_embedded_test_and_swedish_developer_titles_are_relevant(self) -> None:
        for headline, text, lang in (
            ("Utvecklare inom Embedded C/C++", "Du utvecklar inbyggda system i C och C++.", "sv"),
            ("Junior utvecklare inom Embedded C/C++", "Inbyggd mjukvara för fordon.", "sv"),
            ("Test Automation Engineer", "Automate tests for our web platform with Python and Playwright.", "en"),
            ("Javautvecklare", "Vi söker en javautvecklare till vårt team.", "sv"),
            ("Platform Developer (PaaS Developer)", "Develop our cloud platform on Kubernetes.", "en"),
            ("Embeddedutvecklare till AFRY i Jönköping", "Utveckla inbyggd mjukvara i C.", "sv"),
        ):
            with self.subTest(headline=headline):
                result = _classify(headline, text, lang=lang)
                self.assertTrue(result.is_target_role, f"{headline}: {result.role_family} {result.reason_codes}")
                self.assertFalse(result.is_noise)


if __name__ == "__main__":
    unittest.main()
