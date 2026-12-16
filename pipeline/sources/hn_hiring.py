"""Hacker News "Ask HN: Who is hiring?" (monthly), read through HN's public Algolia API.

Two requests per run: find the latest thread, then read all its comments at once. A top-level post is kept
when its first line (the "Company | Role | Location | ..." header) names a Nordic place, or says remote from
Europe or anywhere, and the post is not a contract gig, part-time work or someone looking for work. Each
saved job links to the comment itself. Email addresses in posts are left as they are: they are what the
employer published for applicants.
"""
from __future__ import annotations

import html
import logging
import re
from dataclasses import dataclass, field
from typing import Any, Callable

import requests

logger = logging.getLogger(__name__)

SEARCH_URL = "https://hn.algolia.com/api/v1/search_by_date"
ITEM_URL = "https://hn.algolia.com/api/v1/items/{id}"

_NORDIC = re.compile(
    r"\b(sweden|stockholm|gothenburg|göteborg|goteborg|malmö|malmo|uppsala|lund|linköping|nordics?|scandinavia|"
    r"copenhagen|denmark|aarhus|oslo|norway|helsinki|finland|espoo)\b",
    re.IGNORECASE,
)
_REMOTE_EUROPE = re.compile(
    r"remote[^|\n]{0,40}\b(eu|europe|european|emea|cet|worldwide|global|anywhere)\b"
    r"|\b(eu|europe|emea|worldwide|global|anywhere)\b[^|\n]{0,20}\bremote",
    re.IGNORECASE,
)
_REMOTE = re.compile(r"\bremote\b", re.IGNORECASE)
_NOT_A_JOB = re.compile(
    r"seeking work|\bcontract\b|part[- ]time|hourly|commission|fractional|equity only|unpaid",
    re.IGNORECASE,
)
_ROLE = re.compile(
    r"\b(engineers?|developers?|programmers?|scientists?|coders?|swe|sde|ml|ai|devops|sre|full[- ]?stack|"
    r"backend|back[- ]end|frontend|front[- ]end)\b",
    re.IGNORECASE,
)


@dataclass
class HnResult:
    rows: list[dict[str, Any]] = field(default_factory=list)
    http_requests: int = 0
    thread_id: str | None = None
    error: str | None = None


def _text(value: str) -> str:
    text = re.sub(r"<p>", "\n\n", value, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"[ \t]+", " ", text)
    return re.sub(r"\n\s*\n+", "\n\n", text).strip()


def post_to_row(post: dict[str, Any]) -> dict[str, Any] | None:
    raw = post.get("text")
    post_id = post.get("id")
    if not isinstance(raw, str) or not raw.strip() or not post_id:
        return None
    body = _text(raw)
    header = body.split("\n", 1)[0].strip()
    if _NOT_A_JOB.search(header):
        return None
    nordic = _NORDIC.search(header)
    remote_europe = _REMOTE_EUROPE.search(header)
    if not nordic and not remote_europe:
        return None
    parts = [part.strip() for part in re.split(r"\s+[|–—]\s+|\|", header) if part.strip()]
    if len(parts) < 2:
        return None
    company = re.sub(r"\(\s*https?://[^)\s]+\s*\)|https?://\S+", "", parts[0]).strip()[:120] or parts[0][:120]
    role = next((part for part in parts[1:] if _ROLE.search(part) and not part.lower().startswith("http")), None)
    if not role:
        return None
    place_parts = [part for part in parts[1:] if _NORDIC.search(part) or _REMOTE.search(part)]
    place = "; ".join(place_parts)[:200] or ("Remote (Europe)" if remote_europe else "")
    is_remote = bool(_REMOTE.search(header))
    municipality = place if nordic else "Remote (Europe)"
    return {
        "id": f"hn:{post_id}",
        "headline": role[:200],
        "description": body,
        "employer_name": company,
        "workplace_address": {"city": None, "municipality": municipality[:200], "region": None if nordic else place or None},
        "source_url": f"https://news.ycombinator.com/item?id={post_id}",
        "publication_date": post.get("created_at"),
        "updated_at": post.get("created_at"),
        "application_deadline": None,
        "remote": is_remote,
        "remote_flag": is_remote,
        "source_name": "hn",
        "source_provider": "hn",
        "source_kind": "public_board",
        "is_direct_company_source": False,
    }


def fetch_hn_hiring_jobs(*, timeout_seconds: int = 30, get: Callable[..., Any] = requests.get) -> HnResult:
    result = HnResult()
    headers = {"User-Agent": "swejobs (personal job search)"}
    try:
        result.http_requests += 1
        search = get(
            SEARCH_URL,
            params={"tags": "story,author_whoishiring", "hitsPerPage": 6},
            timeout=timeout_seconds,
            headers=headers,
        )
        search.raise_for_status()
        thread = next(
            (hit for hit in search.json().get("hits") or [] if str(hit.get("title") or "").startswith("Ask HN: Who is hiring?")),
            None,
        )
        if thread is None:
            result.error = "no_who_is_hiring_thread"
            return result
        result.thread_id = str(thread["objectID"])
        result.http_requests += 1
        response = get(ITEM_URL.format(id=result.thread_id), timeout=timeout_seconds, headers=headers)
        response.raise_for_status()
        payload = response.json()
    except Exception as exc:  # noqa: BLE001
        result.error = str(exc)
        logger.warning("HN who-is-hiring fetch failed: %s", exc)
        return result
    for post in payload.get("children") or [] if isinstance(payload, dict) else []:
        if isinstance(post, dict):
            row = post_to_row(post)
            if row:
                result.rows.append(row)
    return result
