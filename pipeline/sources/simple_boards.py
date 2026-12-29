"""Small public job boards that need no key: Recruitee, Personio, Workable and Varbi.

- Recruitee: GET https://<slug>.recruitee.com/api/offers/ (or <custom careers site>/api/offers/)
- Personio:  GET https://<slug>.jobs.personio.de/xml
- Workable:  GET https://apply.workable.com/api/v1/widget/accounts/<slug>?details=true
- Varbi:     GET https://<slug>.varbi.com/what:rssfeed/ (Swedish universities; every open job, no location)

Each is one request per run. Rows are filtered by location and by title keywords, like Ashby.
"""

from __future__ import annotations

import logging
import re
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from typing import Any, Callable

import requests

from ..retry_utils import run_with_backoff
from .base import CompanyFeed, FeedFetchResult, error_indicates_dns_failure, matches_any_keyword, matches_location

logger = logging.getLogger(__name__)


def _strip_html(value: str) -> str:
    text = re.sub(r"<[^>]+>", " ", value or "")
    return re.sub(r"\s+", " ", text).strip()


def _is_url(value: str) -> bool:
    return value.startswith(("http://", "https://"))


def recruitee_endpoint(feed: CompanyFeed) -> str:
    if _is_url(feed.slug_or_url):
        base = feed.slug_or_url.rstrip("/")
        return base if base.endswith("/api/offers") else f"{base}/api/offers/"
    return f"https://{feed.slug_or_url}.recruitee.com/api/offers/"


def personio_endpoint(feed: CompanyFeed) -> str:
    if _is_url(feed.slug_or_url):
        return feed.slug_or_url
    return f"https://{feed.slug_or_url}.jobs.personio.de/xml"


def workable_endpoint(feed: CompanyFeed) -> str:
    if _is_url(feed.slug_or_url):
        return feed.slug_or_url
    return f"https://apply.workable.com/api/v1/widget/accounts/{feed.slug_or_url}?details=true"


def varbi_endpoint(feed: CompanyFeed) -> str:
    if _is_url(feed.slug_or_url):
        base = feed.slug_or_url.rstrip("/")
        return base if base.endswith("what:rssfeed") else f"{base}/what:rssfeed/"
    return f"https://{feed.slug_or_url}.varbi.com/what:rssfeed/"


def _request(feed: CompanyFeed, endpoint: str, provider: str, timeout_seconds: int) -> requests.Response:
    def _do_request() -> requests.Response:
        response = requests.get(endpoint, timeout=timeout_seconds, headers={"accept": "application/json, text/xml"})
        if response.status_code in {429, 500, 502, 503, 504}:
            raise requests.HTTPError(f"Transient {provider} status {response.status_code} for {feed.feed_key}", response=response)
        return response

    return run_with_backoff(
        _do_request,
        retries=3,
        context=f"{provider}:{feed.feed_key}",
        retriable_exceptions=(requests.RequestException, requests.HTTPError),
        should_retry=lambda exc: not error_indicates_dns_failure(str(exc)),
    )


def _row(feed: CompanyFeed, provider: str, job_id: str, *, headline: str, description: str, city: str | None,
         location: str, url: str | None, published: str | None) -> dict[str, Any]:
    return {
        "id": f"{provider}:{feed.feed_key}:{job_id}",
        "headline": headline,
        "description": description,
        "employer_name": feed.company_canonical,
        "workplace_address": {"city": city, "region": location or None, "municipality": city or location or None},
        "source_url": url,
        "publication_date": published,
        "updated_at": published,
        "source_name": provider,
        "source_provider": provider,
        "source_kind": "direct_company_ats",
        "source_company_key": feed.company_canonical,
        "is_direct_company_source": True,
        "lang": "en",
    }


# Each parser turns a response into (headline, description, city, location text, url, published, id) tuples.
Parsed = tuple[str, str, str | None, str, str | None, str | None, str]


def parse_recruitee(response: requests.Response) -> list[Parsed] | None:
    payload = response.json()
    offers = payload.get("offers") if isinstance(payload, dict) else None
    if not isinstance(offers, list):
        return None
    out: list[Parsed] = []
    for offer in offers:
        if not isinstance(offer, dict) or not offer.get("id") or str(offer.get("status") or "published") != "published":
            continue
        places = [str(offer.get("location") or ""), str(offer.get("country") or "")]
        for extra in offer.get("locations") or []:
            if isinstance(extra, dict):
                places.append(" ".join(str(extra.get(key) or "") for key in ("name", "city", "country")))
        description = _strip_html(f"{offer.get('description') or ''} {offer.get('requirements') or ''}")
        out.append((
            str(offer.get("title") or "").strip(),
            description,
            str(offer.get("city") or "").strip() or None,
            " ; ".join(place for place in places if place.strip()),
            offer.get("careers_url") or offer.get("careers_apply_url"),
            offer.get("published_at") or offer.get("created_at"),
            str(offer["id"]),
        ))
    return out


def parse_personio(response: requests.Response) -> list[Parsed] | None:
    try:
        root = ET.fromstring(response.content)
    except ET.ParseError:
        return None
    out: list[Parsed] = []
    for position in root.iter("position"):
        job_id = (position.findtext("id") or "").strip()
        if not job_id:
            continue
        offices = [(position.findtext("office") or "").strip()]
        offices += [(node.text or "").strip() for node in position.iter("additionalOffice")]
        parts = []
        for block in position.iter("jobDescription"):
            parts.append(block.findtext("name") or "")
            parts.append(block.findtext("value") or "")
        out.append((
            (position.findtext("name") or "").strip(),
            _strip_html(" ".join(parts)),
            offices[0] or None,
            " ; ".join(office for office in offices if office),
            (position.findtext("applyUrl") or "").strip() or None,
            (position.findtext("createdAt") or "").strip() or None,
            job_id,
        ))
    return out


def parse_workable(response: requests.Response) -> list[Parsed] | None:
    payload = response.json()
    jobs = payload.get("jobs") if isinstance(payload, dict) else None
    if not isinstance(jobs, list):
        return None
    out: list[Parsed] = []
    for job in jobs:
        if not isinstance(job, dict) or not job.get("shortcode"):
            continue
        places = [" ".join(str(job.get(key) or "") for key in ("city", "state", "country"))]
        for extra in job.get("locations") or []:
            if isinstance(extra, dict):
                places.append(" ".join(str(extra.get(key) or "") for key in ("city", "region", "country")))
        if str(job.get("telecommuting")).lower() == "true":
            places.append("Remote")
        out.append((
            str(job.get("title") or "").strip(),
            _strip_html(str(job.get("description") or "")),
            str(job.get("city") or "").strip() or None,
            " ; ".join(place.strip() for place in places if place.strip()),
            job.get("url") or job.get("shortlink"),
            job.get("published_on") or job.get("created_at"),
            str(job["shortcode"]),
        ))
    return out


def parse_varbi(response: requests.Response) -> list[Parsed] | None:
    try:
        root = ET.fromstring(response.content)
    except ET.ParseError:
        return None
    if root.find("channel") is None:
        return None
    out: list[Parsed] = []
    for item in root.iter("item"):
        link = (item.findtext("link") or "").strip()
        match = re.search(r"jobID:(\d+)", link)
        if not match:
            continue
        published = None
        try:
            published = parsedate_to_datetime((item.findtext("pubDate") or "").strip()).isoformat()
        except (TypeError, ValueError):
            published = None
        out.append((
            (item.findtext("title") or "").strip(),
            _strip_html(item.findtext("description") or ""),
            None,
            "",
            link,
            published,
            match.group(1),
        ))
    return out


def _fetch(feed: CompanyFeed, *, provider: str, endpoint: str, parse: Callable[[requests.Response], list[Parsed] | None],
           timeout_seconds: int, max_rows: int, listing_complete: bool = False,
           board_has_locations: bool = True) -> FeedFetchResult:
    try:
        response = _request(feed, endpoint, provider, timeout_seconds)
    except Exception as exc:  # noqa: BLE001
        message = str(exc)
        logger.warning("%s fetch failed for %s: %s", provider, feed.feed_key, message)
        status = getattr(getattr(exc, "response", None), "status_code", None)
        return FeedFetchResult(
            rows=[],
            http_requests=1,
            http_status=int(status) if status else None,
            error=message,
            provider_status="environment_dns_failure" if error_indicates_dns_failure(message) else None,
        )
    status = int(response.status_code)
    if status >= 400:
        return FeedFetchResult(rows=[], http_requests=1, http_status=status, endpoint_url=endpoint, error=f"http_{status}")
    try:
        parsed = parse(response)
    except ValueError:
        parsed = None
    if parsed is None:
        return FeedFetchResult(rows=[], http_requests=1, http_status=status, endpoint_url=endpoint, error="invalid_payload")

    rows: list[dict[str, Any]] = []
    matching = 0
    for headline, description, city, location, url, published, job_id in parsed:
        if board_has_locations and not matches_location(location, feed.location_filters):
            continue
        if not matches_any_keyword(headline, feed.keywords_any):
            continue
        matching += 1
        if len(rows) >= max_rows:
            continue
        rows.append(_row(feed, provider, job_id, headline=headline, description=description, city=city,
                         location=location, url=url, published=published))
    return FeedFetchResult(
        rows=rows,
        http_requests=1,
        http_status=status,
        endpoint_url=endpoint,
        provider_rows_before_filters=len(parsed),
        matching_rows_before_limit=matching,
        listing_complete=listing_complete,
    )


def fetch_recruitee_jobs(feed: CompanyFeed, *, timeout_seconds: int, max_rows: int, max_http: int = 1) -> FeedFetchResult:
    return _fetch(feed, provider="recruitee", endpoint=recruitee_endpoint(feed), parse=parse_recruitee,
                  timeout_seconds=timeout_seconds, max_rows=max_rows)


def fetch_personio_jobs(feed: CompanyFeed, *, timeout_seconds: int, max_rows: int, max_http: int = 1) -> FeedFetchResult:
    return _fetch(feed, provider="personio", endpoint=personio_endpoint(feed), parse=parse_personio,
                  timeout_seconds=timeout_seconds, max_rows=max_rows)


def fetch_workable_jobs(feed: CompanyFeed, *, timeout_seconds: int, max_rows: int, max_http: int = 1) -> FeedFetchResult:
    return _fetch(feed, provider="workable", endpoint=workable_endpoint(feed), parse=parse_workable,
                  timeout_seconds=timeout_seconds, max_rows=max_rows)


def fetch_varbi_jobs(feed: CompanyFeed, *, timeout_seconds: int, max_rows: int, max_http: int = 1) -> FeedFetchResult:
    # The RSS feed carries every open job at once, so jobs that drop out of it have closed.
    return _fetch(feed, provider="varbi", endpoint=varbi_endpoint(feed), parse=parse_varbi,
                  timeout_seconds=timeout_seconds, max_rows=max_rows, listing_complete=True, board_has_locations=False)
