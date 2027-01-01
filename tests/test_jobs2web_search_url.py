import unittest
from unittest.mock import patch

import requests

from pipeline.sources.jobs2web import _request_html, jobs2web_search_url


class Jobs2WebSearchUrlTests(unittest.TestCase):
    def test_bare_site_defaults_to_sweden(self) -> None:
        self.assertEqual(
            jobs2web_search_url("https://jobs.scania.com/"),
            "https://jobs.scania.com/search/?q=&locationsearch=Sweden",
        )

    def test_explicit_search_url_is_kept(self) -> None:
        url = "https://jobs.teradyne.com/Universal-Robots/search/?q=&locationsearch=Denmark"
        self.assertEqual(jobs2web_search_url(url), url)


class UnreachableBoardTests(unittest.TestCase):
    def test_a_board_that_does_not_answer_is_left_for_the_next_run(self) -> None:
        with patch("pipeline.sources.jobs2web.requests.get", side_effect=requests.ConnectTimeout("no answer")) as get:
            with patch("pipeline.retry_utils.time.sleep"), self.assertRaises(requests.ConnectTimeout):
                _request_html("https://careers.example.test/search/", timeout_seconds=30)
        self.assertEqual(get.call_count, 1)
        self.assertLessEqual(get.call_args.kwargs["timeout"][0], 10)


if __name__ == "__main__":
    unittest.main()


TILE_HTML = """
<ul>
<li class="job-tile job-id-1460972233 job-row-index-1 x" data-url="/job/Sodertalje-Software-Developer/1460972233/" data-row-index="1">
  <div class="tiletitle"><span class="section-title title">
    <a class="jobTitle-link fontcolor70e5" href="/job/Sodertalje-Software-Developer/1460972233/"> Software Developer </a>
  </span></div>
  <div id="job-1460972233-desktop-section-location-value">S&ouml;dert&auml;lje, SE, 151 38 </div>
  <div id="job-1460972233-desktop-section-department-value"> Research and Development </div>
</li>
<li class="job-tile job-id-1465373333 job-row-index-2 x" data-url="/job/Simulation-Capabilities-Developer/1465373333/">
  <a class="jobTitle-link fontcolor70e5" href="/job/Simulation-Capabilities-Developer/1465373333/">Simulation Capabilities Developer</a>
  <div id="job-1465373333-desktop-section-location-value">Södertälje, SE</div>
</li>
</ul>
"""


class Jobs2WebTileLayoutTests(unittest.TestCase):
    def test_tile_layout_rows_are_parsed(self) -> None:
        from pipeline.sources.jobs2web import _parse_listing_rows

        rows, _ = _parse_listing_rows(TILE_HTML, base_url="https://jobs.scania.com/search/")
        self.assertEqual([r["headline"] for r in rows], ["Software Developer", "Simulation Capabilities Developer"])
        self.assertEqual(rows[0]["location"], "Södertälje, SE, 151 38")
        self.assertEqual(rows[0]["department"], "Research and Development")
        self.assertEqual(rows[0]["detail_url"], "https://jobs.scania.com/job/Sodertalje-Software-Developer/1460972233/")
        self.assertEqual(rows[1]["department"], "")
