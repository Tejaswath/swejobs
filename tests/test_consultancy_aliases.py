from __future__ import annotations

import unittest

from pipeline.target_profile import load_target_profile


class ConsultancyAliasTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.profile = load_target_profile("pipeline/config/target_profile.yaml")

    def test_jobtech_employer_names_converge_on_one_canonical(self) -> None:
        cases = {
            "Capgemini Engineering Sverige AB": "capgemini",
            "Sigma Industry South AB": "sigma",
            "Softhouse Nordic AB": "softhouse",
            "Tietoevry Sweden AB": "tieto",
            "Semcon Sweden AB": "knightec",
            "Knowit Aktiebolag (publ)": "knowit",
            "Sopra Steria Sweden AB": "sopra steria",
        }
        for employer, canonical in cases.items():
            with self.subTest(employer=employer):
                self.assertEqual(self.profile.resolve_company(employer)[0], canonical)

    def test_unrelated_companies_are_not_captured_by_consultancy_aliases(self) -> None:
        for employer in ("Acme IT Consulting Group AB", "Sigmund Freud Klinik", "Bonnier News AB"):
            with self.subTest(employer=employer):
                self.assertNotIn(
                    self.profile.resolve_company(employer)[0],
                    {"sigma", "b3", "capgemini", "knightec", "tieto", "softhouse"},
                )


if __name__ == "__main__":
    unittest.main()
