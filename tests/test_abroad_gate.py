"""Abroad (country:XX) jobs are kept only when the owner would surely qualify: strict early-career."""
from __future__ import annotations

import unittest

from pipeline.ingest import IngestionPipeline


def job(**overrides):
    base = {
        "id": 1,
        "headline": "Graduate Software Engineer",
        "lang": "en",
        "is_noise": False,
        "role_family": "backend",
        "career_stage": "graduate",
        "years_required_min": None,
        "is_grad_program": True,
        "reason_codes": ["country:XX"],
    }
    base.update(overrides)
    return base


class AbroadGateTests(unittest.TestCase):
    def gate(self, row):
        return IngestionPipeline._passes_abroad_gate(row)

    def test_keeps_explicit_early_career_english_roles(self) -> None:
        self.assertTrue(self.gate(job()))
        self.assertTrue(self.gate(job(career_stage="junior", is_grad_program=False, years_required_min=1)))

    def test_drops_roles_that_do_not_say_junior(self) -> None:
        self.assertFalse(self.gate(job(career_stage="unknown", is_grad_program=False)))

    def test_drops_senior_restricted_non_english_and_no_visa(self) -> None:
        self.assertFalse(self.gate(job(headline="Senior ML Engineer")))
        self.assertFalse(self.gate(job(lang="de")))
        self.assertFalse(self.gate(job(citizenship_required=True)))
        self.assertFalse(self.gate(job(reason_codes=["country:XX", "visa:no"])))
        self.assertFalse(self.gate(job(role_family="noise")))

    def test_nordic_jobs_are_not_gated(self) -> None:
        self.assertTrue(self.gate(job(career_stage="unknown", is_grad_program=False, reason_codes=["country:NO"])))
        self.assertTrue(self.gate(job(lang="sv", career_stage="unknown", is_grad_program=False, reason_codes=["country:SE"])))


if __name__ == "__main__":
    unittest.main()
