"""NAV's public job vacancy feed for Norway (pam-stilling-feed.nav.no): free, official, no account.

Each run:
1. fetches the current public token (it rotates, so never store it);
2. reads feed pages from a saved cursor, or jumps to ads changed in the last few days on the
   first run (the feed itself starts in 2023, 1,000 ads a page);
3. keeps ACTIVE ads whose title passes `title_ok` (the caller's role-family check);
4. fetches the full ad only for those candidates, and keeps IT ads.

Contact people (names, emails, phone numbers) in the ad are never copied.
The cursor is (page id, index of the next item on that page), so a run that runs out of
requests resumes exactly where it stopped.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from email.utils import format_datetime
from typing import Any, Callable

import requests

logger = logging.getLogger(__name__)

BASE_URL = "https://pam-stilling-feed.nav.no"
TOKEN_URL = f"{BASE_URL}/api/publicToken"
FIRST_RUN_LOOKBACK = timedelta(days=3)


@dataclass
class NavResult:
    rows: list[dict[str, Any]] = field(default_factory=list)
    page_id: str | None = None
    item_index: int = 0
    http_requests: int = 0
    candidates: int = 0
    error: str | None = None


def _strip_html(value: str) -> str:
    text = re.sub(r"<(?:br|/p|/li|/h\d)\s*/?>", "\n", value or "", flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"[ \t]+", " ", text).strip()


def _token(get: Callable[..., requests.Response], timeout: int) -> str:
    response = get(TOKEN_URL, timeout=timeout)
    response.raise_for_status()
    lines = [line.strip() for line in response.text.strip().splitlines() if line.strip()]
    if not lines:
        raise RuntimeError("NAV public token response was empty")
    return lines[-1]


def _is_it(ad: dict[str, Any]) -> bool:
    categories = ad.get("occupationCategories") or []
    return any(str(item.get("level1") or "").strip().upper() == "IT" for item in categories if isinstance(item, dict))


def entry_to_row(entry: dict[str, Any]) -> dict[str, Any] | None:
    ad = entry.get("ad_content")
    if not isinstance(ad, dict) or not ad.get("uuid"):
        return None
    locations = [loc for loc in ad.get("workLocations") or [] if isinstance(loc, dict)]
    first = locations[0] if locations else {}
    city = str(first.get("city") or first.get("municipal") or "").strip().title() or None
    county = str(first.get("county") or "").strip().title() or None
    employer = ad.get("employer") if isinstance(ad.get("employer"), dict) else {}
    due = str(ad.get("applicationDue") or "").strip()
    return {
        "id": f"nav:{ad['uuid']}",
        "headline": str(ad.get("title") or "").strip(),
        "description": _strip_html(str(ad.get("description") or "")),
        "employer_name": str(employer.get("name") or "").strip() or None,
        "workplace_address": {"city": city, "municipality": city, "region": f"{county or ''} Norway".strip()},
        "source_url": ad.get("applicationUrl") or ad.get("sourceurl") or ad.get("link"),
        "publication_date": ad.get("published"),
        "updated_at": ad.get("updated"),
        "application_deadline": due[:10] if re.match(r"^\d{4}-\d{2}-\d{2}", due) else None,
        "source_name": "nav",
        "source_provider": "nav",
        "source_kind": "public_board",
        "is_direct_company_source": False,
    }


def fetch_nav_jobs(
    *,
    page_id: str | None,
    item_index: int,
    title_ok: Callable[[str], bool],
    max_http: int,
    timeout_seconds: int = 30,
    now: datetime | None = None,
    get: Callable[..., requests.Response] = requests.get,
) -> NavResult:
    result = NavResult(page_id=page_id, item_index=item_index)
    budget = max(2, int(max_http))
    try:
        token = _token(get, timeout_seconds)
        result.http_requests += 1
    except Exception as exc:  # noqa: BLE001
        result.error = f"token: {exc}"
        result.http_requests += 1
        return result
    headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}

    current_id = page_id
    index = item_index if page_id else 0
    seen: set[str] = set()  # the feed repeats an ad each time it is updated
    while result.http_requests < budget:
        if current_id:
            url, extra = f"{BASE_URL}/api/v1/feed/{current_id}", {}
        else:
            since = (now or datetime.now(UTC)) - FIRST_RUN_LOOKBACK
            url, extra = f"{BASE_URL}/api/v1/feed", {"If-Modified-Since": format_datetime(since, usegmt=True)}
        try:
            response = get(url, headers={**headers, **extra}, timeout=timeout_seconds)
            result.http_requests += 1
            response.raise_for_status()
            page = response.json()
        except Exception as exc:  # noqa: BLE001
            result.error = f"feed: {exc}"
            break
        current_id = str(page.get("id") or current_id or "") or None
        items = page.get("items") or []

        stopped_early = False
        while index < len(items):
            item = items[index]
            summary = item.get("_feed_entry") or {}
            item_id = str(item.get("id") or summary.get("uuid") or "")
            if (
                item_id in seen
                or str(summary.get("status") or "").upper() != "ACTIVE"
                or not title_ok(str(item.get("title") or ""))
            ):
                index += 1
                continue
            if result.http_requests >= budget:
                stopped_early = True
                break
            result.candidates += 1
            seen.add(item_id)
            try:
                entry_response = get(f"{BASE_URL}{item['url']}", headers=headers, timeout=timeout_seconds)
                result.http_requests += 1
                entry_response.raise_for_status()
                entry = entry_response.json()
            except Exception as exc:  # noqa: BLE001
                logger.warning("NAV entry fetch failed for %s: %s", item.get("id"), exc)
                index += 1
                continue
            ad = entry.get("ad_content") if isinstance(entry, dict) else None
            if isinstance(ad, dict) and _is_it(ad):
                row = entry_to_row(entry)
                if row:
                    result.rows.append(row)
            index += 1

        result.page_id, result.item_index = current_id, index
        if stopped_early:
            break
        next_id = page.get("next_id")
        if not next_id or not items:
            break  # caught up: stay on this page and pick up new items next run
        current_id, index = str(next_id), 0
        result.page_id, result.item_index = current_id, 0
    return result
