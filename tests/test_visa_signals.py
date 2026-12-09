"""visa:sponsor / visa:relocation / visa:no reason codes from the ad text."""
from __future__ import annotations

import unittest

from pipeline.classify import classify_job
from tests.test_junior_first import _profile


def _codes(description: str, headline: str = "Software Engineer") -> list[str]:
    job = {"headline": headline, "description": description, "employer_name": "Example AB", "source_name": "ashby"}
    return classify_job(job, _profile()).reason_codes


class VisaSignalTests(unittest.TestCase):
    def test_sponsorship_offered(self) -> None:
        self.assertIn("visa:sponsor", _codes("Python backend. Visa sponsorship is available for this role."))
        self.assertIn("visa:sponsor", _codes("We support work permit applications and help with your visa."))

    def test_relocation_offered(self) -> None:
        codes = _codes("Build our platform. We offer a relocation package to Stockholm.")
        self.assertIn("visa:relocation", codes)
        self.assertNotIn("visa:sponsor", codes)

    def test_no_sponsorship(self) -> None:
        for text in (
            "Unfortunately we are unable to sponsor visas for this position.",
            "You must already have the right to work in Sweden.",
            "We do not offer visa sponsorship.",
        ):
            with self.subTest(text=text):
                codes = _codes(f"Python developer. {text}")
                self.assertIn("visa:no", codes)
                self.assertNotIn("visa:sponsor", codes)

    def test_citizenship_or_clearance_means_no(self) -> None:
        self.assertIn("visa:no", _codes("Backend work. Swedish citizenship is required for security reasons."))

    def test_silent_ads_get_no_visa_code(self) -> None:
        codes = _codes("Python, Kubernetes and a friendly team in Malmö.")
        self.assertFalse([code for code in codes if code.startswith("visa:")])


if __name__ == "__main__":
    unittest.main()
