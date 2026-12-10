from __future__ import annotations

import unittest
from unittest.mock import patch

from pipeline.ingest import IngestionPipeline
from pipeline.company_registry import company_registry_map
from pipeline.sources.base import CompanyFeed, FeedFetchResult, load_company_feeds


class CompanySourceVerificationTests(unittest.TestCase):
    def test_truecaller_verified_feed_is_enabled_and_registered(self) -> None:
        feeds = {feed.feed_key: feed for feed in load_company_feeds("pipeline/config/company_feeds.yaml")}
        truecaller = feeds["truecaller_greenhouse"]
        self.assertTrue(truecaller.enabled)
        self.assertEqual(truecaller.provider, "greenhouse")
        self.assertEqual(truecaller.slug_or_url, "truecaller")

        registry = company_registry_map("pipeline/config/company_registry.json")
        self.assertEqual(registry["truecaller"].status, "connected")
        self.assertEqual(registry["truecaller"].provider, "greenhouse")

    def test_phase3_supply_feeds_are_enabled(self) -> None:
        feeds = {feed.feed_key: feed for feed in load_company_feeds("pipeline/config/company_feeds.yaml")}
        for feed_key in ("voi_teamtailor", "tibber_teamtailor", "quinyx_teamtailor"):
            with self.subTest(feed_key=feed_key):
                self.assertIn(feed_key, feeds)
                self.assertTrue(feeds[feed_key].enabled, f"{feed_key} should be enabled for Phase 3 supply")

    def test_phase5_supply_feeds_are_enabled(self) -> None:
        feeds = {feed.feed_key: feed for feed in load_company_feeds("pipeline/config/company_feeds.yaml")}
        for feed_key in (
            "adyen_greenhouse",
            "funnel_teamtailor",
            "inriver_teamtailor",
        ):
            with self.subTest(feed_key=feed_key):
                self.assertIn(feed_key, feeds)
                self.assertTrue(feeds[feed_key].enabled, f"{feed_key} should be enabled for Phase 5 supply")

    def test_feeds_verified_on_2026_12_10_are_enabled(self) -> None:
        feeds = {feed.feed_key: feed for feed in load_company_feeds("pipeline/config/company_feeds.yaml")}
        expected = {
            "databricks_greenhouse": ("greenhouse", "databricks"),
            "solita_greenhouse": ("greenhouse", "solita"),
            "validio_ashby": ("ashby", "validio"),
            "mapbox_ashby": ("ashby", "mapbox"),
            "trustpilot_greenhouse": ("greenhouse", "trustpilot"),
            "sierra_ashby": ("ashby", "sierra"),
            "helsing_greenhouse": ("greenhouse", "helsing"),
            "avalanche_lever": ("lever", "avalanchestudios"),
            "bannerflow_teamtailor": ("teamtailor", "https://career.bannerflow.com/"),
            "modularfinance_teamtailor": ("teamtailor", "https://career.modularfinance.com/"),
        }
        for feed_key, (provider, slug) in expected.items():
            with self.subTest(feed_key=feed_key):
                self.assertIn(feed_key, feeds)
                self.assertTrue(feeds[feed_key].enabled)
                self.assertEqual((feeds[feed_key].provider, feeds[feed_key].slug_or_url), (provider, slug))

    def test_european_ai_lab_feeds_are_enabled_with_eu_locations(self) -> None:
        # Verified against our own fetchers on 2026-12-10; abroad roles still pass the strict early-career gate.
        feeds = {feed.feed_key: feed for feed in load_company_feeds("pipeline/config/company_feeds.yaml")}
        expected = {
            "black_forest_labs_ashby": ("ashby", "black-forest-labs"),
            "aleph_alpha_ashby": ("ashby", "alephalpha"),
            "poolside_ashby": ("ashby", "poolside"),
            "photoroom_ashby": ("ashby", "photoroom"),
            "hcompany_ashby": ("ashby", "hcompany"),
            "dust_ashby": ("ashby", "dust"),
            "nabla_ashby": ("ashby", "nabla"),
            "wayve_ashby": ("ashby", "wayve"),
            "polyai_greenhouse": ("greenhouse", "polyai"),
            "isomorphiclabs_greenhouse": ("greenhouse", "isomorphiclabs"),
            "graphcore_greenhouse": ("greenhouse", "graphcore"),
            "nebius_greenhouse": ("greenhouse", "nebius"),
            "faculty_ashby": ("ashby", "faculty"),
            "parloa_ashby": ("ashby", "parloa"),
            "physicsx_greenhouse": ("greenhouse", "physicsx"),
            "cradle_ashby": ("ashby", "cradlebio"),
            "latentlabs_ashby": ("ashby", "latentlabs"),
            "owkin_ashby": ("ashby", "owkin"),
            "quantexa_ashby": ("ashby", "quantexa"),
            "ultralytics_ashby": ("ashby", "ultralytics"),
            "dataiku_greenhouse": ("greenhouse", "dataiku"),
        }
        for feed_key, (provider, slug) in expected.items():
            with self.subTest(feed_key=feed_key):
                feed = feeds[feed_key]
                self.assertTrue(feed.enabled)
                self.assertEqual(feed.provider, provider)
                self.assertEqual(feed.slug_or_url, slug)
                self.assertIn("Europe", feed.location_filters)
                self.assertIn("Sweden", feed.location_filters)
        self.assertIn("London", feeds["helsing_greenhouse"].location_filters)
        self.assertNotIn("stabilityai_greenhouse", feeds)

    def test_boards_verified_dead_on_2026_12_08_stay_disabled(self) -> None:
        # These Greenhouse/Lever boards returned 404 in a live probe on 2026-12-08 (companies
        # moved ATS). Re-enable one only after pointing it at a working source.
        feeds = {feed.feed_key: feed for feed in load_company_feeds("pipeline/config/company_feeds.yaml")}
        for feed_key in (
            "ericsson_greenhouse",
            "volvo_cars_greenhouse",
            "kry_lever",
            "sinch_greenhouse",
            "trustly_greenhouse",
            "embark_studios_greenhouse",
            "betsson_greenhouse",
        ):
            with self.subTest(feed_key=feed_key):
                self.assertIn(feed_key, feeds)
                self.assertFalse(feeds[feed_key].enabled, f"{feed_key} 404s; fix its source before enabling")

    def test_configured_feed_is_verifiable_without_registry_duplicate(self) -> None:
        pipeline = object.__new__(IngestionPipeline)
        pipeline.company_feed_config_path = "ignored"
        pipeline.request_timeout_seconds = 5
        pipeline._fetch_company_feed = lambda feed, max_rows, max_http: FeedFetchResult(
            rows=[
                {
                    "id": "1",
                    "headline": "Software Engineer",
                    "description": "Build software",
                    "source_url": "https://example.test/jobs/1",
                    "publication_date": "2026-06-14",
                }
            ],
            http_requests=1,
            http_status=200,
            endpoint_url="https://example.test/api",
        )
        pipeline._prepare_records = lambda rows: ([], {}, 1)
        feed = CompanyFeed(
            feed_key="example_greenhouse",
            provider="greenhouse",
            slug_or_url="example",
            company_canonical="example",
            display_name="Example",
            enabled=False,
            priority=1,
            location_filters=("Stockholm", "Sweden"),
            keywords_any=("software",),
        )

        with (
            patch("pipeline.ingest.company_registry_map", return_value={}),
            patch("pipeline.ingest.load_company_feeds", return_value=[feed]),
        ):
            report = pipeline.verify_company_sources(company_names=["example"], max_rows=1, max_http_per_provider=1)

        self.assertEqual(len(report["companies"]), 1)
        self.assertEqual(report["companies"][0]["recommended_status"], "connected")
        self.assertEqual(report["companies"][0]["recommended_provider"], "greenhouse")


if __name__ == "__main__":
    unittest.main()
