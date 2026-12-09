"""The worker is a bounded GitHub Actions run. No endless loop or health server may come back."""

from __future__ import annotations

import sys
import unittest
from unittest import mock

import pipeline.ingest as ingest
import pipeline.worker as worker
from pipeline import main as cli


class NoForeverLoopsTests(unittest.TestCase):
    def test_cli_has_no_continuous_poll_command(self) -> None:
        with mock.patch.object(sys, "argv", ["pipeline.main", "poll"]), mock.patch("sys.stderr"):
            with self.assertRaises(SystemExit):
                cli.parse_args()

    def test_cli_still_offers_bounded_cycle(self) -> None:
        with mock.patch.object(sys, "argv", ["pipeline.main", "run-cycle"]):
            self.assertEqual(cli.parse_args().command, "run-cycle")

    def test_pipeline_has_no_poll_forever(self) -> None:
        self.assertFalse(hasattr(ingest.IngestionPipeline, "run_poll_forever"))

    def test_worker_has_no_health_server_or_forever_loop(self) -> None:
        self.assertFalse(hasattr(worker, "start_health_server"))
        self.assertFalse(hasattr(worker, "run_ats_only_forever"))


if __name__ == "__main__":
    unittest.main()
