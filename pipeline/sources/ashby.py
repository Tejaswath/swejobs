"""Ashby public job board (https://api.ashbyhq.com/posting-api/job-board/<slug>): free, no key."""

from __future__ import annotations

import logging
import re
from typing import Any

import requests

from ..retry_utils import run_with_backoff
from .base import CompanyFeed, FeedFetchResult, error_indicates_dns_failure, matches_any_keyword, matches_location

logger = logging.getLogger(__name__)

ASHBY_BOARD_URL = "https://api.ashbyhq.com/posting-api/job-board/{slug}"


def _strip_html(value: str) -> str:
    text = re.sub(r"<[^>]+>", " ", value or "")
    return re.sub(r"\s+", " ", text).strip()


def _address_text(address: Any) -> str:
    if not isinstance(address, dict):
        return ""
    postal = address.get("postalAddress") if isinstance(address.get("postalAddress"), dict) else address
    return " ".join(
        str(postal.get(key) or "") for key in ("addressLocality", "addressRegion", "addressCountry")
    ).strip()


def _locations(job: dict[str, Any]) -> list[tuple[str, str]]:
    """(location name, address text) for the primary and every secondary location."""
    found = [(str(job.get("location") or ""), _address_text(job.get("address")))]
    for secondary in job.get("secondaryLocations") or []:
        if isinstance(secondary, dict):
            found.append((str(secondary.get("location") or ""), _address_text(secondary.get("address"))))
    return found


def _endpoint(feed: CompanyFeed) -> str:
    if feed.slug_or_url.startswith(("http://", "https://")):
        return feed.slug_or_url
    return ASHBY_BOARD_URL.format(slug=feed.slug_or_url)


def fetch_ashby_jobs(
    feed: CompanyFeed,
    *,
    timeout_seconds: int,
    max_rows: int,
    max_http: int = 1,
) -> FeedFetchResult:
    endpoint = _endpoint(feed)

    def _do_request() -> requests.Response:
        response = requests.get(endpoint, timeout=timeout_seconds, headers={"accept": "application/json"})
        if response.status_code in {429, 500, 502, 503, 504}:
            raise requests.HTTPError(f"Transient Ashby status {response.status_code} for {feed.feed_key}", response=response)
        return response

    try:
        response = run_with_backoff(
            _do_request,
            retries=4,
            context=f"ashby:{feed.feed_key}",
            retriable_exceptions=(requests.RequestException, requests.HTTPError),
            should_retry=lambda exc: not error_indicates_dns_failure(str(exc)),
        )
    except Exception as exc:  # noqa: BLE001
        message = str(exc)
        logger.warning("Ashby fetch failed for %s: %s", feed.feed_key, message)
        return FeedFetchResult(
            rows=[],
            http_requests=1,
            http_status=None,
            error=message,
            provider_status="environment_dns_failure" if error_indicates_dns_failure(message) else None,
        )

    status = int(response.status_code)
    if status >= 400:
        return FeedFetchResult(rows=[], http_requests=1, http_status=status, endpoint_url=endpoint, error=f"http_{status}")

    payload = response.json()
    jobs = payload.get("jobs") if isinstance(payload, dict) else None
    if not isinstance(jobs, list):
        return FeedFetchResult(rows=[], http_requests=1, http_status=status, endpoint_url=endpoint, error="invalid_payload")

    rows: list[dict[str, Any]] = []
    matching_rows = 0
    for job in jobs:
        if not isinstance(job, dict) or job.get("isListed") is False or not job.get("id"):
            continue
        headline = str(job.get("title") or "").strip()
        description = str(job.get("descriptionPlain") or "").strip() or _strip_html(str(job.get("descriptionHtml") or ""))

        match = next(
            (
                (name, address)
                for name, address in _locations(job)
                if matches_location(f"{name} {address}", feed.location_filters)
            ),
            None,
        )
        if match is None:
            continue
        # Titles only: Ashby descriptions mention "engineers" in almost every posting, sales and HR included.
        if not matches_any_keyword(headline, feed.keywords_any):
            continue

        matching_rows += 1
        if len(rows) >= max_rows:
            continue
        city = match[0].split(",")[0].strip() or None
        published = job.get("publishedAt") or job.get("updatedAt")
        rows.append(
            {
                "id": f"ashby:{feed.feed_key}:{job['id']}",
                "headline": headline,
                "description": description,
                "employer_name": feed.company_canonical,
                "workplace_address": {"city": city, "region": None, "municipality": city},
                "source_url": job.get("jobUrl") or job.get("applyUrl"),
                "publication_date": published,
                "updated_at": published,
                "source_name": "ashby",
                "source_provider": "ashby",
                "source_kind": "direct_company_ats",
                "source_company_key": feed.company_canonical,
                "is_direct_company_source": True,
                "lang": "en",
            }
        )

    return FeedFetchResult(
        rows=rows,
        http_requests=1,
        http_status=status,
        endpoint_url=endpoint,
        provider_rows_before_filters=len(jobs),
        matching_rows_before_limit=matching_rows,
    )
