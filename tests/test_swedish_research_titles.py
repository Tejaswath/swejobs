"""Swedish university titles (Varbi feeds): research engineers and programmers count when the ad is software work."""
from __future__ import annotations

import unittest

from pipeline.classify import classify_job
from pipeline.target_profile import load_target_profile

PROFILE = load_target_profile("pipeline/config/target_profile.yaml")


def _family(headline: str, description: str) -> str:
    return classify_job({"headline": headline, "description": description, "source_name": "varbi"}, PROFILE).role_family


class SwedishResearchTitleTests(unittest.TestCase):
    def test_research_engineer_in_robot_learning_is_software(self) -> None:
        family = _family(
            "Forskningsingenjör Robotik, Perception och Lärande",
            "Du utvecklar mjukvara för robotar i Python och C++ med maskininlärning och datorseende.",
        )
        self.assertNotEqual(family, "noise")

    def test_programmer_for_a_test_bed_is_software(self) -> None:
        family = _family(
            "Programmerare för en testbädd för autonoma uppkopplade fordon",
            "Du programmerar i Python och utvecklar backend-tjänster och API:er för testbädden.",
        )
        self.assertNotEqual(family, "noise")

    def test_lab_research_engineer_stays_out(self) -> None:
        family = _family(
            "Forskningsingenjör inom antikroppsteknik och cellulära assays",
            "Du arbetar i laboratoriet med cellodling, antikroppar och ELISA.",
        )
        self.assertEqual(family, "noise")


if __name__ == "__main__":
    unittest.main()


KTH_BOILERPLATE = (
    "Det kan förekomma att en anställning hos KTH är placerad i säkerhetsklass. Om så är fallet för just denna "
    "anställning görs en säkerhetsprövning av sökande i enlighet med säkerhetsskyddslagen (2018:585) efter samtycke. "
    "I dessa fall är en förutsättning för anställning att sökande blir godkänd efter säkerhetsprövning."
)


class ConditionalClearanceTests(unittest.TestCase):
    def test_kth_maybe_classified_line_is_not_a_clearance_requirement(self) -> None:
        result = classify_job(
            {"headline": "Research Engineer", "description": "Python and machine learning. " + KTH_BOILERPLATE,
             "source_name": "varbi"},
            PROFILE,
        )
        self.assertFalse(result.security_clearance_required)

    def test_a_real_clearance_requirement_still_counts(self) -> None:
        result = classify_job(
            {"headline": "Software Engineer", "description": "Tjänsten kräver säkerhetsprövning och svenskt medborgarskap.",
             "source_name": "x"},
            PROFILE,
        )
        self.assertTrue(result.security_clearance_required)

    def test_a_real_requirement_right_after_the_boilerplate_still_counts(self) -> None:
        result = classify_job(
            {"headline": "Research Engineer", "description": KTH_BOILERPLATE + " Tjänsten kräver svenskt medborgarskap "
             "och är placerad i säkerhetsklass 2.", "source_name": "varbi"},
            PROFILE,
        )
        self.assertTrue(result.security_clearance_required)
