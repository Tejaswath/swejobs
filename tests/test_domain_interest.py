"""Ads in the owner's chosen domains (climate, energy, food, health, sport, security) rank a little higher."""
from __future__ import annotations

import unittest
from pathlib import Path

from pipeline.classify import classify_job
from pipeline.target_profile import load_target_profile

PROFILE = load_target_profile(Path(__file__).resolve().parents[1] / "pipeline" / "config" / "target_profile.yaml")


def _classify(headline: str, description: str):
    return classify_job({"headline": headline, "description": description, "employer_name": "Example AB", "lang": "en"}, PROFILE)


class DomainInterestTests(unittest.TestCase):
    def test_domain_terms_come_from_the_profile(self) -> None:
        for term in ("heat pump", "hydroponic", "air quality", "tennis", "motorsport", "mental health", "llm security"):
            self.assertIn(term, PROFILE.domain_interest_terms)

    def test_a_software_role_in_a_chosen_domain_gets_the_boost(self) -> None:
        plain = _classify("Software Engineer", "Build backend services in Python for our platform.")
        domain = _classify("Software Engineer", "Build backend services in Python for our heat pump platform.")
        self.assertIn("domain_interest", domain.reason_codes)
        self.assertNotIn("domain_interest", plain.reason_codes)
        self.assertEqual(domain.relevance_score - plain.relevance_score, PROFILE.scoring["domain_interest_weight"])

    def test_terms_match_whole_words_only(self) -> None:
        result = _classify("Software Engineer", "We build sportswear-free tooling, attending events and the clinic-free gym.")
        self.assertNotIn("domain_interest", result.reason_codes)

    def test_non_tech_roles_get_no_boost(self) -> None:
        result = _classify("Tennis coach", "Coach juniors at our tennis club.")
        self.assertNotIn("domain_interest", result.reason_codes)


if __name__ == "__main__":
    unittest.main()
