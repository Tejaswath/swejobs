"""Tester and data-science ads from JobTech that were dropped as noise (live sample, Dec 2026).

Swedish occupation labels are compounds ("Systemtestare/Funktionstestare"), so a whole-word
"testare" pattern never matched them, and "data scientist" had no family at all.
"""
from __future__ import annotations

import unittest

from tests.test_junior_first import _classify


class TesterFamilyTests(unittest.TestCase):
    def test_system_testers_with_swedish_compound_occupation(self) -> None:
        result = _classify("System Testers", "Test our telecom platform.", occupation="Systemtestare/Funktionstestare")
        self.assertEqual(result.role_family, "qa_test")
        self.assertFalse(result.is_noise)

    def test_test_and_verification_engineer(self) -> None:
        self.assertEqual(_classify("Test & Verification engineer", "Verify embedded systems.", occupation="Systemtestare").role_family, "qa_test")

    def test_software_tester_occupation(self) -> None:
        self.assertEqual(_classify("Testare till vårt team", "Manuella tester.", lang="sv", occupation="Mjukvarutestare").role_family, "qa_test")

    def test_test_developer_occupation(self) -> None:
        self.assertEqual(_classify("Testutvecklare", "Automatiserade tester i Python.", lang="sv", occupation="Testutvecklare").role_family, "qa_test")


class DataScienceFamilyTests(unittest.TestCase):
    def test_data_scientist_is_ai_ml(self) -> None:
        result = _classify("Data Scientist  AI och datorseende (Göteborg)", "Modeller för bildanalys.", occupation="Data scientist")
        self.assertEqual(result.role_family, "ai_ml")
        self.assertFalse(result.is_noise)

    def test_swedish_machine_learning_word(self) -> None:
        self.assertEqual(_classify("Utvecklare inom maskininlärning", "Python och PyTorch.", lang="sv").role_family, "ai_ml")


class StillNotSoftwareTests(unittest.TestCase):
    def test_it_project_manager_stays_out(self) -> None:
        self.assertTrue(_classify("Teknisk projektledare", "Leda IT-projekt.", lang="sv", occupation="Projektledare, IT").is_noise)

    def test_helpdesk_stays_out(self) -> None:
        self.assertTrue(_classify("IT-supporttekniker", "Hjälpa användare.", lang="sv", occupation="Helpdesktekniker/Supporttekniker").is_noise)

    def test_attestation_is_not_testing(self) -> None:
        self.assertNotEqual(_classify("Ekonomiassistent", "Attestera fakturor och kontestera.", lang="sv").role_family, "qa_test")


if __name__ == "__main__":
    unittest.main()
