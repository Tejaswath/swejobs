"""Fill in the ad text for boards whose job list doesn't include it.

Workday, SmartRecruiters and SuccessFactors (jobs2web) list titles only, so those jobs were matched on the
title alone and their years, Swedish and clearance rules were never checked. Each run reads a few ads from the
employer's own ad page, rotating by id, and classifies them again with the full text. The feeds keep that text
on later runs (IngestionPipeline._with_stored_text).
"""

from __future__ import annotations

import html
import logging
import re
import time
from datetime import UTC, datetime
from functools import lru_cache
from typing import Any, Callable
from urllib.parse import urlsplit

import requests

from .sources import workday
from .sources.base import load_company_feeds
from .sources.jobs2web import HTML_HEADERS

logger = logging.getLogger(__name__)

# Ads read per run. Workday calls are spaced 3 seconds apart, so 12 take about half a minute.
PER_RUN: dict[str, int] = {"smartrecruiters": 30, "jobs2web": 15, "workday": 12}
WORKDAY_CHECKS_PER_RUN = 10
# A refused Workday call often gets through a little later (37 of 94 did, 29 December to 1 January).
WORKDAY_RETRY_SECONDS = (3, 6, 12)
MIN_TEXT_CHARS = 200
MAX_TEXT_CHARS = 15_000
FEED_CONFIG = "pipeline/config/company_feeds.yaml"

_WORKDAY_HOST = re.compile(r"^([a-z0-9_-]+)\.wd\d+\.myworkdayjobs\.com$")
_LOCALE = re.compile(r"^[a-z]{2}(?:-[A-Za-z]{2})?$")
_FILLED = "Sorry, this position has been filled"
_SR_SECTIONS = ("jobDescription", "qualifications", "additionalInformation", "companyDescription")


def html_to_text(value: str) -> str:
    text = re.sub(r"(?is)<(script|style)\b.*?</\1>", " ", value or "")
    text = re.sub(r"(?i)<li\b[^>]*>", "\n- ", text)
    text = re.sub(r"(?i)<br\s*/?>|</?(?:p|div|h[1-6]|ul|ol|tr|table|section)\b[^>]*>", "\n", text)
    text = html.unescape(re.sub(r"<[^>]+>", "", text)).replace("\xa0", " ")
    lines = (re.sub(r"[ \t\r\f\v]+", " ", line).strip() for line in text.split("\n"))
    return "\n".join(line for line in lines if line and line != "-")


@lru_cache(maxsize=1)
def _jobs2web_hosts() -> frozenset[str]:
    return frozenset(
        urlsplit(feed.slug_or_url).hostname or "" for feed in load_company_feeds(FEED_CONFIG) if feed.provider == "jobs2web"
    )


def detail_request(provider: str, source_url: str | None) -> str | None:
    """The address that holds this ad's text, or None. Only the boards' own hosts are ever fetched."""
    parts = urlsplit(str(source_url or ""))
    host = (parts.hostname or "").lower()
    path = [piece for piece in parts.path.split("/") if piece]
    if parts.scheme != "https":
        return None
    if provider == "smartrecruiters" and host == "jobs.smartrecruiters.com" and len(path) >= 2:
        posting = path[1].split("-", 1)[0]
        return f"https://api.smartrecruiters.com/v1/companies/{path[0]}/postings/{posting}"
    if provider == "workday" and "job" in path:
        tenant = _WORKDAY_HOST.match(host)
        if path and _LOCALE.match(path[0]):
            path = path[1:]
        if tenant and len(path) >= 3 and path[1] == "job":
            return f"https://{host}/wday/cxs/{tenant.group(1)}/{'/'.join(path)}"
    if provider == "jobs2web" and host in _jobs2web_hosts():
        return str(source_url)
    return None


def _balanced_span(page: str) -> str:
    """The inside of <span itemprop="description">, which itself holds more spans."""
    start = re.search(r'<span[^>]*itemprop="description"[^>]*>', page, re.IGNORECASE)
    if not start:
        return ""
    depth = 1
    for tag in re.finditer(r"<(/?)span\b[^>]*>", page[start.end():], re.IGNORECASE):
        depth += -1 if tag.group(1) else 1
        if depth == 0:
            return page[start.end(): start.end() + tag.start()]
    return ""


def parse_detail(provider: str, response: Any) -> tuple[str, bool]:
    """(ad text, closed). A job is closed only when the site says so, never because a request was blocked."""
    if provider == "workday" and response.status_code == 403:
        try:
            body = response.json()
        except ValueError:
            return "", False
        # Workday's own answer for an ad that was taken down; an address that never existed gives 404 and S21.
        return "", isinstance(body, dict) and body.get("errorCode") == "S22"
    if response.status_code == 404 and provider == "smartrecruiters":
        return "", True
    if response.status_code != 200:
        return "", False
    if provider == "jobs2web":
        text = html_to_text(_balanced_span(response.text))[:MAX_TEXT_CHARS]
        return text, not text and _FILLED in response.text
    try:
        body = response.json()
    except ValueError:
        return "", False
    if provider == "workday":
        return html_to_text(str((body.get("jobPostingInfo") or {}).get("jobDescription") or ""))[:MAX_TEXT_CHARS], False
    if body.get("active") is False:
        return "", True
    sections = (body.get("jobAd") or {}).get("sections") or {}
    blocks = []
    for name in _SR_SECTIONS:
        section = sections.get(name) or {}
        text = html_to_text(str(section.get("text") or ""))
        if text:
            blocks.append("\n".join(part for part in (str(section.get("title") or "").strip(), text) if part))
    return "\n\n".join(blocks)[:MAX_TEXT_CHARS], False


def _pace_workday() -> None:
    workday._pace()


def _get(provider: str, url: str) -> Any:
    if provider == "workday":
        for wait in (*WORKDAY_RETRY_SECONDS, None):
            response = workday.SESSION.get(url, headers=workday.REQUEST_HEADERS, timeout=20, allow_redirects=False)
            if response.status_code != 429 or wait is None:
                return response
            time.sleep(wait)
    headers = HTML_HEADERS if provider == "jobs2web" else {"Accept": "application/json"}
    return requests.get(url, headers=headers, timeout=20, allow_redirects=False)


def _close(storage: Any, rows: list[dict[str, Any]]) -> None:
    removed_at = datetime.now(UTC).isoformat()
    storage.deactivate_jobs([int(row["id"]) for row in rows], removed_at=removed_at)
    storage.insert_job_events([
        {"job_id": int(row["id"]), "event_type": "removed", "event_time": removed_at, "payload_hash": row.get("payload_hash")}
        for row in rows
    ])


def close_taken_down_workday_ads(
    pipeline: Any, *, limit: int = WORKDAY_CHECKS_PER_RUN, get: Callable[..., Any] | None = None
) -> dict[str, Any]:
    """Ask Workday about a few open ads and close the ones it took down.

    A feed closes missing ads only after reading a company's whole list, which Workday rarely lets a runner do
    for Axis, Telia and Accenture.
    """
    storage = pipeline.storage
    key = "ad_details:workday:last_checked_id"
    after = int(storage.get_ingestion_state([key]).get(key) or 0)
    rows = sorted(storage.fetch_active_ads_with_text(provider="workday"), key=lambda row: (int(row["id"]) <= after, int(row["id"])))
    report: dict[str, Any] = {"open": len(rows), "checked": 0, "closed": 0, "rate_limited": []}
    blocked: set[str] = set()
    closed: list[dict[str, Any]] = []
    # Go on after the last ad that got an answer. Without any, start one further: the first call has the best chance.
    last_id = int(rows[0]["id"]) if rows else after
    for row in rows:
        if report["checked"] >= limit:
            break
        url = detail_request("workday", row.get("source_url"))
        host = urlsplit(url or "").hostname or ""
        if not url or host in blocked:
            continue
        _pace_workday()
        try:
            response = get(url) if get else _get("workday", url)
        except Exception as exc:  # noqa: BLE001
            logger.info("Workday check failed for job %s: %s", row["id"], exc)
            blocked.add(host)
            continue
        if response.status_code == 429:
            blocked.add(host)
            report["rate_limited"].append(host)
            continue
        report["checked"] += 1
        last_id = int(row["id"])
        if parse_detail("workday", response)[1]:
            closed.append(row)
    if closed:
        _close(storage, closed)
    report["closed"] = len(closed)
    storage.upsert_ingestion_state({key: str(last_id)})
    return report


def fill_missing_ad_texts(
    pipeline: Any, *, limits: dict[str, int] | None = None, get: Callable[..., Any] | None = None
) -> dict[str, Any]:
    limits = PER_RUN if limits is None else limits
    storage = pipeline.storage
    report: dict[str, Any] = {"checked": 0, "filled": 0, "closed": 0, "rate_limited": []}
    cursors = {provider: f"ad_details:{provider}:last_id" for provider in limits}
    state = storage.get_ingestion_state(list(cursors.values()))
    jobs: list[dict[str, Any]] = []
    tags: dict[int, list[str]] = {}
    closed: list[dict[str, Any]] = []

    for provider, limit in limits.items():
        if limit <= 0:
            continue
        after = int(state.get(cursors[provider]) or 0)
        batch = storage.fetch_active_ads_without_text(provider=provider, after_id=after, limit=limit)
        if not batch and after:
            batch = storage.fetch_active_ads_without_text(provider=provider, after_id=0, limit=limit)
        last_id = after
        # Sites limit requests per company, so one refusal only rules out that company's ads for this run.
        blocked: set[str] = set()
        for row in batch:
            url = detail_request(provider, row.get("source_url"))
            last_id = int(row["id"])
            host = urlsplit(url or "").hostname or ""
            if not url or host in blocked:
                continue
            if provider == "workday":
                _pace_workday()
            try:
                response = get(url) if get else _get(provider, url)
            except Exception as exc:  # noqa: BLE001
                logger.info("Ad text fetch failed for job %s: %s", row["id"], exc)
                blocked.add(host)  # a site that does not answer would cost 20 s per ad
                continue
            if response.status_code == 429:
                blocked.add(host)
                report["rate_limited"].append(host)
                continue
            report["checked"] += 1
            text, is_closed = parse_detail(provider, response)
            if is_closed:
                closed.append(row)
            elif len(text) >= MIN_TEXT_CHARS:
                record = pipeline._build_reclassify_fallback_record(row)
                record["description"] = text
                job, job_tags = pipeline._classify_and_prepare(record)
                jobs.append(job)
                tags[int(job["id"])] = job_tags
        storage.upsert_ingestion_state({cursors[provider]: str(last_id)})

    if jobs:
        storage.persist_batch(jobs=jobs, tags_by_job_id=tags, events=[])
    if closed:
        _close(storage, closed)
    report["filled"], report["closed"] = len(jobs), len(closed)
    return report
