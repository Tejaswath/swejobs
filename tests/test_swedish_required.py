"""Ads that ask for Swedish in words the first rules missed (live on 2027-01-02), and ads where it is only a plus."""

from __future__ import annotations

import unittest

from pipeline.classify import classify_job, requires_swedish
from tests.test_classify_restrictions import _profile

REQUIRED = (
    "- English and Swedish full professional proficiency.\nIt's a Plus if You Have Experience With:\n- Kafka",
    "Professional proficiency in both Swedish and English, written and spoken",
    "- Good command of Swedish and English, spoken and written",
    "Very good command of Swedish and English, both spoken and written",
    "Good knowledge of Swedish and English",
    "Fluent in English, and at least moderate in Swedish",
    "Requirements At least intermediate skills in Swedish. We work very close as a small team",
    "- Language skills: Swedish is the primary working language, and strong communication skills in English are also required.",
    "Experience with Docker is a plus.\n- Good command of Swedish and English",
    "Nice to have:\n- Kafka\n\nRequirements:\n- Good knowledge of Swedish",
    "Fluency in Swedish is required.",
)
NOT_REQUIRED = (
    "Meritorious\nExperience with dSPACE.\nGood knowledge of Swedish.",
    "Bonus points if you have:\nExperience with AI\nGood command of Swedish\n\nWhat Axis has to offer",
    "It is meritorious if you have\nFamiliarity with C# and JavaScript\nAdvanced knowledge of Swedish.",
    "Fluency in English, both written and spoken It is a plus if you also have experience with Kubernetes "
    "Swedish, both written and spoken Who we think you are",
    "It's a plus if you have good knowledge of Swedish",
    "Fluent in English (Swedish is a plus)",
    "Knowledge of Swedish is considered a strong merit for day-to-day collaboration",
    "Good knowledge of Swedish is desired",
    "Swedish and/or German language skills are a plus",
    "Good command of Swedish or English",
    "Good knowledge of Swedish labour law",
    "English is our corporate language, but you are welcome to write your application in Swedish or Norwegian",
    "Send your CV in Swedish or English",
)


class SwedishRequiredTests(unittest.TestCase):
    def test_wordings_that_ask_for_swedish(self) -> None:
        for text in REQUIRED:
            with self.subTest(text=text):
                self.assertTrue(requires_swedish(text))

    def test_swedish_as_a_plus_is_not_a_requirement(self) -> None:
        for text in NOT_REQUIRED:
            with self.subTest(text=text):
                self.assertFalse(requires_swedish(text))

    def test_the_import_sees_the_heading_above_a_list(self) -> None:
        def swedish(description: str) -> bool:
            job = {"headline": "Backend Engineer", "description": description, "occupation_label": "Software Engineer",
                   "employer_name": "Example AB", "lang": "en", "remote_flag": False}
            return classify_job(job, _profile()).swedish_required

        ask = "Good command of Swedish and English"
        self.assertTrue(swedish(f"<h3>Requirements</h3><ul><li>Python</li><li>{ask}</li></ul>"))
        self.assertFalse(swedish(f"<h3>Meritorious</h3><ul><li>Python</li><li>{ask}</li></ul>"))
        self.assertTrue(swedish(f"Requirements\n- Docker is a plus\n- {ask}"))
        self.assertFalse(swedish(f"Meritorious\n- Docker\n- {ask}"))


if __name__ == "__main__":
    unittest.main()
