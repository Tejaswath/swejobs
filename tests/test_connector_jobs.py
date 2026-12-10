import unittest

from connector.jobs import (
    apply_method,
    clean_description,
    folder_name,
    job_reference,
    parse_jobtech_ad,
)

SPAZA_AD = {
    "id": "31808164",
    "headline": "Junior mjukvaruutvecklare till SPAZA",
    "application_deadline": "2027-01-01T23:59:59",
    "webpage_url": "https://arbetsformedlingen.se/platsbanken/annonser/31808164",
    "application_details": {"information": None, "reference": None, "email": "application@spaza.se", "via_af": False, "url": None, "other": None},
    "application_contacts": [
        {"name": "Anna Svensson", "description": "Head of development", "email": "Anna@Spaza.se", "telephone": "+46 70 000 00 00", "contact_type": None},
        {"name": None, "description": None, "email": None, "telephone": None},
    ],
    "employer": {"name": "Runius Design AB", "url": "https://spaza.se"},
}


class ParseJobtechAdTests(unittest.TestCase):
    def test_reads_email_application_and_contacts(self):
        details = parse_jobtech_ad(SPAZA_AD)
        self.assertEqual(details["email"], "application@spaza.se")
        self.assertIsNone(details["url"])
        self.assertEqual(details["deadline"], "2027-01-01")
        self.assertEqual(details["contacts"], [{"name": "Anna Svensson", "title": "Head of development", "email": "anna@spaza.se", "phone": "+46 70 000 00 00"}])
        self.assertEqual(details["employer_website"], "https://spaza.se")

    def test_tolerates_missing_or_odd_fields(self):
        details = parse_jobtech_ad({"application_details": "nope", "application_contacts": "x"})
        self.assertEqual(details["contacts"], [])
        self.assertIsNone(details["email"])
        self.assertEqual(parse_jobtech_ad(None)["contacts"], [])

    def test_rejects_invalid_email(self):
        ad = {"application_details": {"email": "not an email"}}
        self.assertIsNone(parse_jobtech_ad(ad)["email"])


class ApplyMethodTests(unittest.TestCase):
    def test_email_application_wins(self):
        method = apply_method({"source_name": "jobtech", "source_url": "https://arbetsformedlingen.se/platsbanken/annonser/1"}, {"email": "jobs@x.se", "url": None})
        self.assertEqual(method["kind"], "email")
        self.assertEqual(method["email"], "jobs@x.se")

    def test_employer_url_from_ad(self):
        method = apply_method({"source_name": "jobtech", "source_url": "https://arbetsformedlingen.se/platsbanken/annonser/1"}, {"email": None, "url": "https://x.teamtailor.com/jobs/1"})
        self.assertEqual(method, {"kind": "url", "url": "https://x.teamtailor.com/jobs/1", "email": None, "note": None})

    def test_ats_job_uses_source_url(self):
        method = apply_method({"source_name": "ashby", "source_url": "https://jobs.ashbyhq.com/legora/abc"}, None)
        self.assertEqual(method["kind"], "url")
        self.assertEqual(method["url"], "https://jobs.ashbyhq.com/legora/abc")

    def test_platsbanken_without_details_points_to_the_ad(self):
        method = apply_method({"source_name": "jobtech", "source_url": "https://arbetsformedlingen.se/platsbanken/annonser/9"}, {"email": None, "url": None, "information": "Ring oss"})
        self.assertEqual(method["kind"], "ad")
        self.assertEqual(method["note"], "Ring oss")


class JobReferenceTests(unittest.TestCase):
    def test_employer_reference_first(self):
        self.assertEqual(job_reference({"id": 5, "source_name": "jobtech", "source_url": ""}, {"reference": "REF-77"}), "Ref. REF-77")

    def test_platsbanken_ad_id(self):
        self.assertEqual(job_reference({"id": 31808164, "source_name": "jobtech", "source_url": ""}, {"reference": None}), "Platsbanken ad 31808164")

    def test_ats_ids(self):
        cases = {
            "https://jobs.ericsson.com/careers/job-invite/790944/": "Job ID 790944",
            "https://jobs.ericsson.com/job-invite/790944/": "Job ID 790944",
            "https://arm.wd1.myworkdayjobs.com/en-US/Careers/job/Sweden-Lund/Graduate-Engineer_R12345": "Job ID R12345",
            "https://x.wd3.myworkdayjobs.com/x/job/Lund/Dev_JR-00123-1": "Job ID JR-00123-1",
            "https://boards.greenhouse.io/acme/jobs/4567890": "Job ID 4567890",
            "https://job-boards.greenhouse.io/acme/jobs/4567890?gh_src=x": "Job ID 4567890",
            "https://career.acme.se/jobs/6123456-junior-developer": "Job ID 6123456",
            "https://jobs.smartrecruiters.com/Acme/744000012345678-developer": "Job ID 744000012345678",
        }
        for url, expected in cases.items():
            with self.subTest(url=url):
                self.assertEqual(job_reference({"id": 1, "source_name": "ats", "source_url": url}, None), expected)

    def test_unreadable_ids_give_none(self):
        self.assertIsNone(job_reference({"id": 1, "source_name": "ashby", "source_url": "https://jobs.ashbyhq.com/legora/62ee78da-c4ce-490c-a97c-43a019730df6"}, None))


class TextTests(unittest.TestCase):
    def test_clean_description_strips_html_and_caps_length(self):
        text = clean_description("<p>Hello&nbsp;<b>world</b></p><ul><li>One</li><li>Two</li></ul>" + "x" * 50, max_chars=40)
        self.assertTrue(text.startswith("Hello world\n- One\n- Two"))
        self.assertTrue(text.endswith("…"))
        self.assertLessEqual(len(text), 41)

    def test_folder_name_is_safe_and_stable(self):
        name = folder_name({"id": 3650202348542066, "employer_name": "legora", "headline": 'Solutions Engineer: "Associate" / Stockholm?'})
        self.assertEqual(name, "legora - Solutions Engineer Associate Stockholm [3650202348542066]")
        long = folder_name({"id": 1, "employer_name": "A" * 80, "headline": "B" * 80})
        self.assertLessEqual(len(long), 100)
        self.assertTrue(long.endswith("[1]"))


if __name__ == "__main__":
    unittest.main()
