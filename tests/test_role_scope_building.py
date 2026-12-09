"""Owner decision 2026-12-09: building roles only (software, AI engineer, forward-deployed
engineer), student-only jobs hidden, other internships tagged "intern:check"."""
from __future__ import annotations

import unittest

from tests.test_junior_first import _classify


class BuildingRolesTests(unittest.TestCase):
    def test_forward_deployed_engineer_is_a_target_role(self) -> None:
        result = _classify("Forward Deployed Engineer", "Build and ship integrations with customers using Python.")
        self.assertFalse(result.is_noise)
        self.assertTrue(result.is_target_role)

    def test_forward_deployed_ai_engineer_is_ai(self) -> None:
        self.assertEqual(_classify("Forward-Deployed AI Engineer", "Deploy LLM agents for customers.").role_family, "ai_ml")

    def test_applied_ai_engineer_is_ai(self) -> None:
        self.assertEqual(_classify("Applied AI Engineer", "Ship AI features.").role_family, "ai_ml")

    def test_ai_developer_is_ai(self) -> None:
        self.assertEqual(_classify("AI Developer", "Build products on top of language models.").role_family, "ai_ml")

    def test_agent_engineer_is_ai(self) -> None:
        self.assertEqual(_classify("Agent Engineer", "Build agentic workflows.").role_family, "ai_ml")

    def test_data_center_technician_stays_out(self) -> None:
        self.assertTrue(_classify("Junior Data Center Technician", "Rack servers and swap disks.").is_noise)


class StudentOnlyTests(unittest.TestCase):
    def test_student_assistant_is_hidden(self) -> None:
        result = _classify("Student Assistant, Software Quality Assurance", "Test our golf software part-time.")
        self.assertTrue(result.is_noise)
        self.assertIn("student_only", result.reason_codes)

    def test_working_student_is_hidden(self) -> None:
        self.assertTrue(_classify("Working Student - Backend Engineering", "Python backend.").is_noise)

    def test_werkstudent_is_hidden(self) -> None:
        self.assertTrue(_classify("Werkstudent Softwareentwicklung", "Python backend.").is_noise)

    def test_final_year_intern_is_hidden(self) -> None:
        result = _classify("Workplace & Security Engineer - Final Year Intern", "Design and automate internal systems.")
        self.assertTrue(result.is_noise)
        self.assertIn("student_only", result.reason_codes)

    def test_penultimate_year_internship_is_hidden(self) -> None:
        self.assertTrue(_classify("Penultimate Year Software Engineering Internship", "Python.").is_noise)

    def test_swedish_student_job_is_hidden(self) -> None:
        self.assertTrue(_classify("Studentmedarbetare inom systemutveckling", "Extrajobb vid sidan av studierna.", lang="sv").is_noise)

    def test_internship_requiring_enrolment_is_hidden(self) -> None:
        result = _classify("Software Engineering Intern", "You must be currently enrolled in a university programme.")
        self.assertTrue(result.is_noise)

    def test_internship_open_to_graduates_is_kept_and_tagged(self) -> None:
        result = _classify(
            "Software Engineering Intern",
            "Students who are currently enrolled or recent graduates are welcome. Python and React.",
        )
        self.assertFalse(result.is_noise)
        self.assertIn("intern:check", result.reason_codes)

    def test_plain_internship_is_tagged_check_eligibility(self) -> None:
        result = _classify("Backend Developer Internship", "Python services.")
        self.assertFalse(result.is_noise)
        self.assertIn("intern:check", result.reason_codes)

    def test_graduate_programme_is_not_tagged(self) -> None:
        result = _classify("Graduate Software Engineer", "Our graduate programme for software engineers. Python.")
        self.assertFalse(result.is_noise)
        self.assertNotIn("intern:check", result.reason_codes)
        self.assertNotIn("student_only", result.reason_codes)

    def test_international_does_not_look_like_intern(self) -> None:
        result = _classify("Software Engineer, International Payments", "Build payment services.")
        self.assertNotIn("intern:check", result.reason_codes)


if __name__ == "__main__":
    unittest.main()
