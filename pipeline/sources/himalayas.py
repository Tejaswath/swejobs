"""Himalayas' free public remote-jobs API (https://himalayas.app/api), remote-from-Sweden lane.

Each run sends one search per query: country=Sweden (the employer can hire someone living there),
full-time only, entry and mid level. The API's terms allow listing its jobs on other boards; every saved
job links to its Himalayas page. Contract gigs and AI-training work (task auditors, "AI trainers") are
dropped, and one company can fill at most MAX_PER_COMPANY places so a single big poster can't crowd out
everyone else.
"""
from __future__ import annotations

import html
import logging
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Callable

import requests

logger = logging.getLogger(__name__)

API_URL = "https://himalayas.app/jobs/api/search"
DEFAULT_QUERIES: tuple[str, ...] = (
    "software engineer",
    "backend engineer",
    "full stack",
    "machine learning",
    "ai engineer",
    "data engineer",
    "python developer",
)
MAX_PER_COMPANY = 3

_GIG_TITLE = re.compile(
    r"\b(freelance|contract(?:or)?|part[- ]time|weekend|task|auditor|annotat\w*|tutor|trainer|rater|labell?er|evaluator)\b",
    re.IGNORECASE,
)
# Roles whose title asks for another language than English or Swedish.
_OTHER_LANGUAGE_TITLE = re.compile(
    r"\b(dutch|french|german|spanish|italian|portuguese|polish|czech|romanian|hungarian|greek|turkish|arabic|"
    r"japanese|korean|mandarin|chinese)\b",
    re.IGNORECASE,
)


@dataclass
class HimalayasResult:
    rows: list[dict[str, Any]] = field(default_factory=list)
    http_requests: int = 0
    error: str | None = None


def _strip_html(value: str) -> str:
    text = re.sub(r"<(br|/p|/li|/h\d)[^>]*>", "\n", value, flags=re.I)
    text = re.sub(r"<li[^>]*>", "- ", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r" *\n *", "\n", text)
    return re.sub(r"\n\s*\n+", "\n\n", text).strip()


def _iso(epoch: Any) -> str | None:
    if isinstance(epoch, (int, float)) and epoch > 0:
        return datetime.fromtimestamp(int(epoch), tz=UTC).isoformat()
    return None


def ad_to_row(ad: dict[str, Any]) -> dict[str, Any] | None:
    title = str(ad.get("title") or "").strip()
    url = str(ad.get("applicationLink") or ad.get("guid") or "").strip()
    company = str(ad.get("companyName") or "").strip()
    if not title or not url.startswith("https://") or not company:
        return None
    if str(ad.get("employmentType") or "").strip().lower() != "full time":
        return None
    if _GIG_TITLE.search(title) or _OTHER_LANGUAGE_TITLE.search(title):
        return None
    slug = url.rstrip("/").split("/jobs/")[-1][:120]
    company_slug = str(ad.get("companySlug") or url.rstrip("/").split("/companies/")[-1].split("/")[0])[:80]
    where = "Remote, hires in Sweden"

    published = _iso(ad.get("pubDate"))
    return {
        "id": f"himalayas:{company_slug}:{slug}",
        "headline": title,
        "description": _strip_html(str(ad.get("description") or ad.get("excerpt") or "")),
        "employer_name": company,
        "workplace_address": {"city": None, "municipality": "Remote (Sweden)", "region": where},
        "source_url": url,
        "publication_date": published,
        "updated_at": published,
        "application_deadline": _iso(ad.get("expiryDate")),
        "remote": True,
        "remote_flag": True,
        "source_name": "himalayas",
        "source_provider": "himalayas",
        "source_kind": "public_board",
        "is_direct_company_source": False,
    }


def fetch_himalayas_jobs(
    *,
    queries: tuple[str, ...] = DEFAULT_QUERIES,
    timeout_seconds: int = 30,
    get: Callable[..., Any] = requests.get,
) -> HimalayasResult:
    result = HimalayasResult()
    seen: set[str] = set()
    per_company: dict[str, int] = {}
    errors: list[str] = []
    for query in queries:
        result.http_requests += 1
        try:
            response = get(
                API_URL,
                params={
                    "q": query,
                    "country": "Sweden",
                    "employment_type": "Full Time",
                    "seniority": "Entry-level,Mid-level",
                },
                timeout=timeout_seconds,
                headers={"User-Agent": "swejobs (personal job search)"},
            )
            response.raise_for_status()
            payload = response.json()
        except Exception as exc:  # noqa: BLE001
            errors.append(f"{query}: {exc}")
            logger.warning("Himalayas search failed for %r: %s", query, exc)
            continue
        for ad in payload.get("jobs") or [] if isinstance(payload, dict) else []:
            if not isinstance(ad, dict):
                continue
            row = ad_to_row(ad)
            if row is None or row["id"] in seen:
                continue
            company = row["employer_name"].lower()
            if per_company.get(company, 0) >= MAX_PER_COMPANY:
                continue
            seen.add(row["id"])
            per_company[company] = per_company.get(company, 0) + 1
            result.rows.append(row)
    if errors:
        result.error = "; ".join(errors)
    return result
