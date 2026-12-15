"""Ads often spell the number out: "Five years of ..." must count like "5 years of ..."."""
from __future__ import annotations

import unittest

from pipeline.classify import _extract_years_required


class YearsInWordsTests(unittest.TestCase):
    def test_english_word_number(self) -> None:
        text = "Five years of professional software engineering experience, including two years building applied AI/ML"
        self.assertEqual(_extract_years_required(text), 5)

    def test_english_word_number_alone(self) -> None:
        self.assertEqual(_extract_years_required("You have three years of experience with Python."), 3)

    def test_word_number_with_digits_in_brackets(self) -> None:
        self.assertEqual(_extract_years_required("at least four (4) years of experience"), 4)

    def test_swedish_word_number(self) -> None:
        self.assertEqual(_extract_years_required("Du har minst fem års erfarenhet av C++."), 5)

    def test_words_without_years_are_ignored(self) -> None:
        self.assertIsNone(_extract_years_required("One of the best teams; two offices and three products."))


if __name__ == "__main__":
    unittest.main()
