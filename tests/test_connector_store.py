import json
import unittest

try:
    import httpx
except ImportError:  # pragma: no cover - httpx arrives with supabase in CI
    raise unittest.SkipTest("httpx is not installed")

from connector.store import Store, StoreError

UID = "user-1"
JOB = {
    "id": 31808164,
    "headline": "Junior mjukvaruutvecklare till SPAZA",
    "employer_name": "Runius Design AB",
    "source_url": "https://arbetsformedlingen.se/platsbanken/annonser/31808164",
    "role_family": "software_engineering",
}


class FakePostgrest:
    """Answers like PostgREST: canned rows for GETs, echoed rows for inserts, scripted failures."""

    def __init__(self) -> None:
        self.calls: list[dict] = []
        self.rows: dict[str, list[dict]] = {}
        self.fail: dict[str, list[tuple[int, dict]]] = {}

    def __call__(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if "/storage/v1/object/" in path:
            self.calls.append({"method": request.method, "table": "storage", "path": path})
            return httpx.Response(200, content=b"%PDF-1.4 cv")
        table = path.rsplit("/", 1)[-1]
        body = json.loads(request.content) if request.content else None
        self.calls.append({"method": request.method, "table": table, "params": dict(request.url.params), "json": body, "headers": request.headers})
        failures = self.fail.get(table)
        if failures:
            status, payload = failures.pop(0)
            return httpx.Response(status, json=payload)
        if request.method == "GET":
            return httpx.Response(200, json=self.rows.get(table, []))
        if request.method == "POST":
            row = dict(body) if isinstance(body, dict) else {}
            row.setdefault("id", f"new-{table}")
            return httpx.Response(201, json=[row])
        return httpx.Response(204)

    def of(self, method: str, table: str) -> list[dict]:
        return [call for call in self.calls if call["method"] == method and call["table"] == table]


class StoreTestCase(unittest.TestCase):
    def make(self, user_id: str | None = UID) -> Store:
        self.api = FakePostgrest()
        client = httpx.Client(transport=httpx.MockTransport(self.api))
        return Store("https://example.supabase.co", "service-key", user_id, client=client)


class WhoTests(StoreTestCase):
    def test_missing_credentials_explain_where_they_come_from(self):
        with self.assertRaises(StoreError) as caught:
            Store("", "", None)
        self.assertIn(".env", str(caught.exception))

    def test_single_profile_row_is_the_owner(self):
        store = self.make(user_id=None)
        self.api.rows["user_profile"] = [{"user_id": "u-9"}]
        self.assertEqual(store.user_id(), "u-9")
        self.assertEqual(store.user_id(), "u-9")
        self.assertEqual(len(self.api.of("GET", "user_profile")), 1)

    def test_ambiguous_owner_asks_for_the_setting(self):
        for rows in ([], [{"user_id": "a"}, {"user_id": "b"}]):
            store = self.make(user_id=None)
            self.api.rows["user_profile"] = rows
            with self.assertRaises(StoreError) as caught:
                store.user_id()
            self.assertIn("SWEJOBS_USER_ID", str(caught.exception))

    def test_errors_name_the_status_but_never_the_key(self):
        store = self.make()
        self.api.fail["jobs"] = [(401, {"message": "Invalid API key"})]
        with self.assertRaises(StoreError) as caught:
            store.job(1)
        self.assertIn("401", str(caught.exception))
        self.assertNotIn("service-key", str(caught.exception))


class ReadTests(StoreTestCase):
    def test_search_strips_filter_syntax_from_the_query(self):
        store = self.make()
        store.search_jobs('Solutions (Engineer), "AI"*', limit=99)
        params = self.api.of("GET", "jobs")[0]["params"]
        self.assertEqual(params["limit"], "25")
        self.assertEqual(
            params["or"],
            '(headline.ilike."*Solutions Engineer AI*",employer_name.ilike."*Solutions Engineer AI*",company_canonical.ilike."*Solutions Engineer AI*")',
        )
        self.assertEqual(params["is_active"], "eq.true")

    def test_empty_search_lists_newest_without_a_filter(self):
        store = self.make()
        store.search_jobs("  ", limit=0)
        params = self.api.of("GET", "jobs")[0]["params"]
        self.assertNotIn("or", params)
        self.assertEqual(params["limit"], "1")

    def test_job_id_is_coerced_to_an_integer(self):
        store = self.make()
        self.assertIsNone(store.job("42"))
        self.assertEqual(self.api.of("GET", "jobs")[0]["params"]["id"], "eq.42")

    def test_resume_download_reads_the_private_bucket(self):
        store = self.make()
        self.assertEqual(store.download_resume("u/cv.pdf"), b"%PDF-1.4 cv")
        self.assertTrue(self.api.calls[0]["path"].endswith("/storage/v1/object/resume-files/u/cv.pdf"))


class MarkAppliedTests(StoreTestCase):
    def test_new_application_mirrors_the_app(self):
        store = self.make()
        self.assertEqual(store.mark_applied(JOB, "sent by email"), {"application": "added to Applications"})
        insert = self.api.of("POST", "applications")[0]
        self.assertEqual(insert["json"]["request_id"], f"swejobs-{UID}-31808164")
        self.assertEqual(insert["json"]["status"], "applied")
        self.assertEqual(insert["json"]["source"], "swejobs")
        self.assertEqual(insert["json"]["notes"], "sent by email")
        self.assertEqual(insert["params"]["on_conflict"], "user_id,request_id")
        self.assertIn("resolution=ignore-duplicates", insert["headers"]["prefer"])
        self.assertEqual(self.api.of("POST", "tracked_jobs")[0]["json"]["status"], "applied")
        feedback = self.api.of("POST", "job_feedback_events")[0]["json"]
        self.assertEqual((feedback["signal_type"], feedback["job_title"]), ("apply", JOB["headline"]))
        self.assertEqual(feedback["job_external_key"], JOB["source_url"])

    def test_existing_application_and_later_status_are_left_alone(self):
        store = self.make()
        self.api.rows["applications"] = [{"id": "a1", "status": "interviewing"}]
        self.api.rows["tracked_jobs"] = [{"id": "t1", "status": "interviewing"}]
        result = store.mark_applied(JOB)
        self.assertIn("interviewing", result["application"])
        self.assertEqual(self.api.of("POST", "applications"), [])
        self.assertEqual(self.api.of("POST", "tracked_jobs"), [])
        self.assertEqual(self.api.of("PATCH", "tracked_jobs"), [])

    def test_saved_job_moves_to_applied(self):
        store = self.make()
        self.api.rows["tracked_jobs"] = [{"id": "t1", "status": "saved"}]
        store.mark_applied(JOB)
        patch = self.api.of("PATCH", "tracked_jobs")[0]
        self.assertEqual((patch["params"]["id"], patch["json"]), ("eq.t1", {"status": "applied"}))

    def test_feedback_retries_without_job_title_before_the_migration(self):
        store = self.make()
        self.api.fail["job_feedback_events"] = [(400, {"code": "PGRST204", "message": "Could not find the 'job_title' column of 'job_feedback_events'"})]
        store.record_feedback(JOB, "apply")
        inserts = self.api.of("POST", "job_feedback_events")
        self.assertEqual(len(inserts), 2)
        self.assertNotIn("job_title", inserts[1]["json"])

    def test_other_feedback_failures_are_swallowed(self):
        store = self.make()
        self.api.fail["job_feedback_events"] = [(403, {"message": "permission denied"})]
        store.record_feedback(JOB, "apply")
        self.assertEqual(len(self.api.of("POST", "job_feedback_events")), 1)


class TouchTests(StoreTestCase):
    def touch(self, store: Store, email: str = "Anna@Spaza.se") -> str:
        return store.log_touch(
            name="Anna Svensson", email=email, company="Runius Design AB", title="CTO",
            role="Junior developer", message="x" * 5000, job_id=31808164, follow_up_on="2026-12-17",
        )

    def test_known_person_is_reused_by_email(self):
        store = self.make()
        self.api.rows["recruiters"] = [{"id": "r1"}]
        self.api.rows["applications"] = [{"id": "a1", "status": "applied"}]
        self.assertEqual(self.touch(store), "r1")
        self.assertEqual(self.api.of("GET", "recruiters")[0]["params"]["email"], "eq.anna@spaza.se")
        self.assertEqual(self.api.of("POST", "recruiters"), [])
        touch = self.api.of("POST", "outreach_touches")[0]["json"]
        self.assertEqual((touch["recruiter_id"], touch["application_id"], touch["channel"]), ("r1", "a1", "email"))
        self.assertEqual(touch["follow_up_on"], "2026-12-17")
        self.assertEqual(len(touch["message"]), 4000)

    def test_new_person_is_saved_first(self):
        store = self.make()
        self.assertEqual(self.touch(store), "new-recruiters")
        person = self.api.of("POST", "recruiters")[0]["json"]
        self.assertEqual((person["email"], person["title"], person["notes"]), ("anna@spaza.se", "CTO", "About: Junior developer"))
        self.assertIsNone(self.api.of("POST", "outreach_touches")[0]["json"]["application_id"])


if __name__ == "__main__":
    unittest.main()
