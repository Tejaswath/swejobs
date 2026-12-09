"""Arbeitnow's free public job API, visa-sponsorship lane.

One request per run: page 1 of `?visa_sponsorship=true` (about 270 ads, newest first, updated hourly).
Each saved job links back to its Arbeitnow page, as the API's terms ask. The pipeline keeps only a
handful: abroad jobs must pass the strict early-career gate.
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

API_URL = "https://www.arbeitnow.com/api/job-board-api"


@dataclass
class ArbeitnowResult:
    rows: list[dict[str, Any]] = field(default_factory=list)
    http_requests: int = 0
    error: str | None = None


def _strip_html(value: str) -> str:
    text = re.sub(r"<(br|/p|/li|/h\d)[^>]*>", "\n", value, flags=re.I)
    text = re.sub(r"<li[^>]*>", "- ", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"[ \t]+", " ", text)
    return re.sub(r"\n\s*\n+", "\n\n", text).strip()


def ad_to_row(ad: dict[str, Any]) -> dict[str, Any] | None:
    slug = str(ad.get("slug") or "").strip()
    title = str(ad.get("title") or "").strip()
    url = str(ad.get("url") or "").strip()
    if not slug or not title or not url:
        return None
    location = str(ad.get("location") or "").strip() or ("Remote" if ad.get("remote") else "")
    created = ad.get("created_at")
    published = (
        datetime.fromtimestamp(int(created), tz=UTC).isoformat() if isinstance(created, (int, float)) else None
    )
    return {
        "id": f"arbeitnow:{slug}",
        "headline": title,
        "description": _strip_html(str(ad.get("description") or "")),
        "employer_name": str(ad.get("company_name") or "").strip() or None,
        "workplace_address": {"city": location or None, "municipality": location or None, "region": None},
        "source_url": url,
        "publication_date": published,
        "updated_at": published,
        "application_deadline": None,
        "source_name": "arbeitnow",
        "source_provider": "arbeitnow",
        "source_kind": "public_board",
        "is_direct_company_source": False,
    }


def fetch_arbeitnow_jobs(
    *, timeout_seconds: int = 30, get: Callable[..., requests.Response] = requests.get
) -> ArbeitnowResult:
    result = ArbeitnowResult(http_requests=1)
    try:
        response = get(
            API_URL,
            params={"visa_sponsorship": "true"},
            timeout=timeout_seconds,
            headers={"User-Agent": "swejobs (personal job search)"},
        )
        response.raise_for_status()
        payload = response.json()
    except Exception as exc:  # noqa: BLE001
        result.error = str(exc)
        logger.warning("Arbeitnow fetch failed: %s", exc)
        return result
    for ad in payload.get("data") or [] if isinstance(payload, dict) else []:
        if isinstance(ad, dict):
            row = ad_to_row(ad)
            if row:
                result.rows.append(row)
    return result
