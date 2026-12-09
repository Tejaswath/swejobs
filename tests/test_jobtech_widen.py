from __future__ import annotations

import unittest

from pipeline.classify import classify_job
from tests.test_classify_restrictions import _profile
from tests.test_jobtech_guardrails import FIXED_NOW, FakeStorage, make_pipeline

IT_FIELD = "apaJ_2ja_LuF"


def _calls_by_lane(pipeline):
    return pipeline.client.calls


class WiderJobTechSearchTests(unittest.TestCase):
    def test_entry_level_lane_searches_it_ads(self) -> None:
        pipeline = make_pipeline(FakeStorage())
        pipeline.run_jobtech_topup(limit=100, apply=False, since_days=21, max_age_days=21, now=FIXED_NOW)
        entry = [call for call in pipeline.client.calls if call["query"] == "entry level"]
        self.assertEqual(len(entry), 1)
        self.assertEqual(entry[0]["occupation_field"], IT_FIELD)

    def test_junior_is_also_searched_across_every_occupation_field(self) -> None:
        pipeline = make_pipeline(FakeStorage())
        pipeline.run_jobtech_topup(limit=100, apply=False, since_days=21, max_age_days=21, now=FIXED_NOW)
        junior_fields = [call["occupation_field"] for call in pipeline.client.calls if call["query"] == "junior"]
        self.assertIn(IT_FIELD, junior_fields)
        self.assertIn(None, junior_fields)

    def test_unused_early_career_budget_goes_to_the_general_sweep(self) -> None:
        pipeline = make_pipeline(FakeStorage())
        pipeline.client.events_by_query = {None: [{"id": n} for n in range(1, 200)]}
        report = pipeline.run_jobtech_topup(limit=100, apply=False, since_days=21, max_age_days=21, now=FIXED_NOW)
        general_calls = [call for call in pipeline.client.calls if call["query"] is None and call["occupation_field"] == IT_FIELD]
        self.assertEqual(len(general_calls), 1)
        # Early lanes found nothing, so the sweep gets the whole run's budget.
        self.assertEqual(general_calls[0]["limit"], 100)
        general_report = next(lane for lane in report["lanes"] if lane["lane"] == "general")
        self.assertEqual(general_report["fetched"], 100)

    def test_lane_weights_still_add_up_to_the_limit(self) -> None:
        pipeline = make_pipeline(FakeStorage())
        budgets = pipeline._jobtech_search_lane_budgets(100)
        self.assertEqual(sum(budgets.values()), 100)
        self.assertIn("early_entry_level", budgets)
        self.assertIn("early_junior_any_field", budgets)


class GraderMissTests(unittest.TestCase):
    def _classify(self, headline: str):
        return classify_job({"headline": headline, "description": "", "lang": "sv"}, _profile())

    def test_platform_engineer_and_application_developer_are_software_roles(self) -> None:
        for title in ("Platform Engineer", "Applikationsutvecklare ekonomisystem"):
            with self.subTest(title=title):
                result = self._classify(title)
                self.assertTrue(result.is_target_role, title)
                self.assertFalse(result.is_noise, title)


if __name__ == "__main__":
    unittest.main()
