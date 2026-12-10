"""Owner's UX brief 2026-12-10: the filter has to keep its promise (no Swedish-only, citizenship or
clearance roles shown as eligible). Ads in a language you can't read are hidden, Swedish-language ads
are kept but tagged "lang:sv" (check: may need Swedish), defence ads without explicit clearance text
are kept but tagged "check:clearance", junk titles and sales roles are dropped. Solutions (building,
not sales) and associate product roles are wanted, tagged "kind:solutions" / "kind:product"."""
from __future__ import annotations

import unittest

from functools import lru_cache
from pathlib import Path

from pipeline.classify import ad_language, classify_job
from pipeline.target_profile import TargetProfile, load_target_profile


@lru_cache(maxsize=1)
def _profile() -> TargetProfile:
    # The production profile, so these tests see the real exclusion list and score gates.
    return load_target_profile(str(Path(__file__).resolve().parents[1] / "pipeline" / "config" / "target_profile.yaml"))

SWEDISH_TEXT = (
    "Vi söker en junior systemutvecklare som vill vara med och bygga våra tjänster. Du kommer att arbeta "
    "i ett team med erfarna kollegor och har erfarenhet av Java eller C#. Hos oss får du utvecklas och "
    "ta ansvar för egna uppgifter inom webb och moln."
)
FINNISH_TEXT = (
    "Haemme kokenutta kehittäjää tiimiimme. Sinulla on kokemusta Node.js:stä ja pilvipalveluista, ja "
    "meillä pääset työskentelemään asiakkaiden kanssa. Etsimme henkilöä, joka on myös hyvä kommunikoimaan "
    "sekä suomeksi että englanniksi."
)
NORWEGIAN_TEXT = (
    "Vi søker en utvikler som ønsker å jobbe med våre kunder. Du blir en del av et team som ikke er redd "
    "for å ta ansvar, og stillingen passer for deg som er nyutdannet og liker å bygge programvare."
)
GERMAN_TEXT = (
    "Wir suchen eine Softwareentwicklerin oder einen Softwareentwickler für unser Team. Du arbeitest mit "
    "uns an der Plattform und bist auch bei der Planung dabei. Erfahrung mit Python ist ein Plus, aber nicht nötig."
)
ENGLISH_TEXT = (
    "We are looking for a junior software engineer to join our team. You will build and ship features "
    "with Python and React, and you will learn from the engineers around you."
)
SAAB_BOILERPLATE = (
    "Tjänsten kräver att du genomgår och godkänns enligt vid var tid gällande bestämmelser för säkerhetsskydd. "
    "För befattningar där Saab har krav på säkerhetsklassinplacering kan, i förekommande fall, medföra krav på visst medborgarskap."
)


def _classify(headline: str, description: str = "", *, employer: str = "Example AB", lang: str = "en"):
    return classify_job(
        {"headline": headline, "description": description, "occupation_label": "", "employer_name": employer, "lang": lang},
        _profile(),
    )


class AdLanguageTests(unittest.TestCase):
    def test_reads_the_language_of_the_text(self) -> None:
        self.assertEqual(ad_language("Systemutvecklare", SWEDISH_TEXT), "sv")
        self.assertEqual(ad_language("Kokenut Node.js-kehittäjä", FINNISH_TEXT), "fi")
        self.assertEqual(ad_language("Utvikler", NORWEGIAN_TEXT), "no")
        self.assertEqual(ad_language("Softwareentwickler (m/w/d)", GERMAN_TEXT), "de")
        self.assertEqual(ad_language("Software Engineer", ENGLISH_TEXT), "en")

    def test_html_in_the_description_is_ignored(self) -> None:
        escaped = "&lt;div&gt;&lt;p&gt;" + ENGLISH_TEXT + "&lt;/p&gt;&lt;/div&gt;"
        self.assertEqual(ad_language("Software Engineer", escaped), "en")

    def test_title_only_ads_use_the_title(self) -> None:
        self.assertEqual(ad_language("Mjukvaruutvecklare inom AI", ""), "sv")
        self.assertEqual(ad_language("Embeddedutvecklare till AFRY i Jönköping", ""), "sv")
        self.assertEqual(ad_language("Kokenut Java full-stack -ohjelmistokehittäjä", ""), "fi")
        self.assertEqual(ad_language("Data Engineer i Östersund", ""), "en")
        self.assertEqual(ad_language("Cloud Engineer", ""), "en")

    def test_an_english_ad_with_a_swedish_paragraph_is_english(self) -> None:
        self.assertEqual(ad_language("Software Engineer", ENGLISH_TEXT * 3 + " Vi söker dig som vill bygga."), "en")


class LanguageFilterTests(unittest.TestCase):
    def test_swedish_ad_is_kept_and_tagged(self) -> None:
        result = _classify("Junior systemutvecklare", SWEDISH_TEXT, lang="sv")
        self.assertFalse(result.is_noise)
        self.assertTrue(result.is_target_role)
        self.assertIn("lang:sv", result.reason_codes)

    def test_english_ad_has_no_language_tag(self) -> None:
        result = _classify("Junior Software Engineer", ENGLISH_TEXT)
        self.assertTrue(result.is_target_role)
        self.assertFalse([code for code in result.reason_codes if code.startswith("lang:")])

    def test_finnish_ad_is_hidden(self) -> None:
        result = _classify("Kokenut Node.js-kehittäjä", FINNISH_TEXT, lang="sv")
        self.assertTrue(result.is_noise)
        self.assertFalse(result.is_target_role)
        self.assertIn("lang:fi", result.reason_codes)

    def test_english_title_with_finnish_text_is_hidden(self) -> None:
        self.assertTrue(_classify("AI Engineer", FINNISH_TEXT).is_noise)

    def test_norwegian_and_german_ads_are_hidden(self) -> None:
        self.assertIn("lang:no", _classify("Junior utvikler", NORWEGIAN_TEXT).reason_codes)
        self.assertTrue(_classify("Junior utvikler", NORWEGIAN_TEXT).is_noise)
        self.assertTrue(_classify("Junior Softwareentwickler (m/w/d)", GERMAN_TEXT).is_noise)

    def test_swedish_title_only_ad_is_kept_and_tagged(self) -> None:
        result = _classify("Mjukvaruutvecklare inom AI", "", employer="AFRY")
        self.assertFalse(result.is_noise)
        self.assertIn("lang:sv", result.reason_codes)


class DefenceTests(unittest.TestCase):
    def test_saab_security_rules_boilerplate_means_clearance(self) -> None:
        result = _classify("Mjukvaruutvecklare", SWEDISH_TEXT + " " + SAAB_BOILERPLATE, employer="SAAB Aktiebolag", lang="sv")
        self.assertTrue(result.security_clearance_required)
        self.assertTrue(result.is_noise)

    def test_register_check_means_clearance(self) -> None:
        result = _classify("Junior Software Engineer", ENGLISH_TEXT + " En registerkontroll kommer att göras.")
        self.assertTrue(result.security_clearance_required)

    def test_security_class_placement_means_clearance(self) -> None:
        result = _classify("Junior Software Engineer", ENGLISH_TEXT + " Tjänsten är placerad i säkerhetsklass 3.")
        self.assertTrue(result.security_clearance_required)

    def test_defence_employer_without_clearance_text_is_kept_but_flagged(self) -> None:
        result = _classify("Junior Software Engineer", ENGLISH_TEXT, employer="Saab AB")
        self.assertFalse(result.is_noise)
        self.assertIn("check:clearance", result.reason_codes)
        self.assertNotIn("visa:no", result.reason_codes)

    def test_defence_industry_in_the_title_is_flagged(self) -> None:
        result = _classify("DevOps-ingenjör till försvarsindustrin", "", employer="AFRY")
        self.assertFalse(result.is_noise)
        self.assertIn("check:clearance", result.reason_codes)

    def test_defence_company_in_the_text_is_flagged(self) -> None:
        result = _classify("Junior Simulation Engineer", ENGLISH_TEXT + " Helsing is a defence AI company.", employer="helsing")
        self.assertIn("check:clearance", result.reason_codes)

    def test_cyber_defense_is_not_the_defence_industry(self) -> None:
        result = _classify("Cyber Defense Engineer", ENGLISH_TEXT, employer="H&M Group")
        self.assertNotIn("check:clearance", result.reason_codes)

    def test_technician_compound_title_is_not_a_building_role(self) -> None:
        self.assertTrue(_classify("Windowstekniker till IAM", "", employer="Example AB").is_noise)


class SolutionsAndProductTests(unittest.TestCase):
    def test_solutions_engineer_who_builds_is_a_target_role(self) -> None:
        result = _classify(
            "Solutions Engineer Associate",
            "Work with customers to build integrations and prototypes in Python and TypeScript on top of our API.",
        )
        self.assertTrue(result.is_target_role)
        self.assertEqual(result.role_family, "software_engineering")
        self.assertIn("kind:solutions", result.reason_codes)

    def test_implementation_engineer_is_a_solutions_role(self) -> None:
        result = _classify("Junior Implementation Engineer", "Configure and integrate our platform for customers using SQL and APIs.")
        self.assertTrue(result.is_target_role)
        self.assertIn("kind:solutions", result.reason_codes)

    def test_sales_solutions_engineer_with_a_quota_is_hidden(self) -> None:
        result = _classify(
            "Solutions Engineer",
            "Partner with Account Executives to run demos and exceed your quota. OTE includes commission.",
        )
        self.assertTrue(result.is_noise)
        self.assertIn("sales_oriented", result.reason_codes)

    def test_sales_titles_are_hidden(self) -> None:
        for title in (
            "Account Executive",
            "Sales Development Representative (SDR)",
            "Business Development Representative",
            "Presales Engineer",
            "Pre-Sales Solutions Engineer",
            "Commission-only Closer / Setter",
        ):
            with self.subTest(title=title):
                self.assertTrue(_classify(title, "Build demos in Python and integrate our backend API for customers.").is_noise)

    def test_associate_product_manager_in_tech_is_kept(self) -> None:
        result = _classify("Associate Product Manager", "Work with engineers and designers on our SaaS platform and its API.")
        self.assertFalse(result.is_noise)
        self.assertTrue(result.is_target_role)
        self.assertIn("kind:product", result.reason_codes)
        self.assertNotEqual(result.career_stage, "senior")

    def test_graduate_product_manager_programme_is_kept(self) -> None:
        result = _classify("Product Manager Graduate Programme", "Rotate through product teams building our mobile app.")
        self.assertTrue(result.is_target_role)
        self.assertIn("kind:product", result.reason_codes)

    def test_plain_product_manager_stays_out(self) -> None:
        self.assertTrue(_classify("Product Manager", "Own the roadmap for our SaaS platform.").is_noise)

    def test_associate_product_manager_outside_tech_stays_out(self) -> None:
        self.assertTrue(_classify("Associate Product Manager", "Develop our skincare range with suppliers and retail buyers.").is_noise)


class JunkTitleTests(unittest.TestCase):
    def test_a_title_that_is_a_web_address_is_hidden(self) -> None:
        result = _classify("luciaprotocol.com", ENGLISH_TEXT)
        self.assertTrue(result.is_noise)
        self.assertIn("junk_title", result.reason_codes)

    def test_commission_only_in_the_text_is_hidden(self) -> None:
        self.assertTrue(_classify("Junior Software Engineer", ENGLISH_TEXT + " This is a commission-only role.").is_noise)

    def test_dotted_technology_names_are_not_web_addresses(self) -> None:
        self.assertFalse(_classify(".NET Developer", ENGLISH_TEXT).is_noise)
        self.assertFalse(_classify("Junior Node.js Developer", ENGLISH_TEXT).is_noise)


if __name__ == "__main__":
    unittest.main()


class FullStackTests(unittest.TestCase):
    """Full-stack roles were only soft-included, so junior full-stack ads never counted as targets (Dec 2026)."""

    def test_full_stack_titles_are_target_roles(self) -> None:
        cases = (
            ("Fullstack Developer – Backstage (Stockholm)", "Build web features in React and Node.js with our team.", "en"),
            ("Junior Fullstackutvecklare", SWEDISH_TEXT, "sv"),
            ("Full Stack Engineer, Demos - R&D", "Build demos in TypeScript and Python.", "en"),
        )
        for headline, description, lang in cases:
            with self.subTest(headline=headline):
                result = _classify(headline, description, lang=lang)
                self.assertTrue(result.is_target_role, result.reason_codes)
                self.assertEqual(result.role_family, "full_stack")

    def test_full_stack_in_the_ad_text_does_not_make_a_software_role(self) -> None:
        cases = (
            ("Critical Facilities Engineer", "You will own the full stack of mechanical and electrical systems in our data center."),
            ("Chief Power Engineer (Data Centers)", "Lead the full-stack power design for our data centers, from grid to rack."),
        )
        for headline, description in cases:
            with self.subTest(headline=headline):
                result = _classify(headline, description)
                self.assertFalse(result.is_target_role, result.reason_codes)

    def test_generic_titles_still_take_their_family_from_other_software_words(self) -> None:
        result = _classify("Product Engineer - Canvas", "Build backend services and APIs in Go, and full-stack features in React.")
        self.assertTrue(result.is_target_role, result.reason_codes)
        self.assertNotEqual(result.role_family, "full_stack")

    def test_hardware_and_facilities_titles_stay_out_even_when_the_company_blurb_mentions_ai(self) -> None:
        blurb = "Nebius builds infrastructure for applied AI and machine learning teams."
        for headline in ("Chief Power Engineer (Data Centers)", "Critical Facilities Engineer", "Quantum Hardware Engineer"):
            with self.subTest(headline=headline):
                self.assertFalse(_classify(headline, blurb).is_target_role)

    def test_chief_is_a_senior_title(self) -> None:
        self.assertEqual(_classify("Chief Software Engineer", "Build our platform in Go.").career_stage, "senior")
