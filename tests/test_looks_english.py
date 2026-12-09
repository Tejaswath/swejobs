"""Most ATS connectors hard-code lang="en", so the abroad and Norway lanes check the text itself."""
from __future__ import annotations

import unittest

from pipeline.ingest import IngestionPipeline
from pipeline.normalize import looks_english

FRENCH = (
    "Au sein de l'équipe plateforme, vous allez développer et industrialiser des API, des outils internes "
    "et des modules d'infrastructure en Python et Go. Nous recherchons une personne curieuse pour notre équipe."
)
GERMAN = (
    "Wir suchen für unser Team in Berlin eine Junior Softwareentwicklerin. Du arbeitest mit modernen Tools "
    "und bist für die Entwicklung unserer Plattform verantwortlich. Bei uns erwartet dich ein tolles Team."
)
NORWEGIAN = (
    "Vi søker en junior utvikler som vil jobbe med skyløsninger. Du blir en del av et team som har ansvar "
    "for drift og videreutvikling av våre systemer, og du får god opplæring."
)
ENGLISH = (
    "We are looking for a graduate software engineer to join our team in Amsterdam. You will work with "
    "Python and Go, and you will build the tools our customers use every day. Experience with cloud is a plus."
)
ENGLISH_WITH_FOREIGN_FOOTER = ENGLISH + " Wir freuen uns auf deine Bewerbung."


class LooksEnglishTests(unittest.TestCase):
    def test_detects_english(self) -> None:
        self.assertTrue(looks_english("Graduate Software Engineer", ENGLISH))
        self.assertTrue(looks_english("Graduate Software Engineer", ENGLISH_WITH_FOREIGN_FOOTER))

    def test_rejects_other_languages(self) -> None:
        self.assertFalse(looks_english("Platform Engineer", FRENCH))
        self.assertFalse(looks_english("Junior Softwareentwickler", GERMAN))
        self.assertFalse(looks_english("Junior utvikler", NORWEGIAN))

    def test_title_only_ads_are_kept(self) -> None:
        self.assertTrue(looks_english("Graduate Software Engineer", ""))


class LaneUsesTextTests(unittest.TestCase):
    def test_abroad_gate_rejects_french_ad_marked_english(self) -> None:
        job = {
            "headline": "Platform Engineer",
            "description": FRENCH,
            "lang": "en",
            "is_noise": False,
            "role_family": "backend",
            "career_stage": "junior",
            "is_grad_program": False,
            "reason_codes": ["country:XX"],
        }
        self.assertFalse(IngestionPipeline._passes_abroad_gate(job))
        self.assertTrue(IngestionPipeline._passes_abroad_gate({**job, "description": ENGLISH}))


if __name__ == "__main__":
    unittest.main()
