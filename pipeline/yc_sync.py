"""Daily sync of hiring YC companies into the public `startups` table.

Source: the free yc-oss dataset on GitHub Pages (https://github.com/yc-oss/api). One ~2.6 MB download a
day; nothing is deleted, companies that leave the list are marked `is_hiring = false`. Founders and jobs
are filled on demand by the startup-founders Edge Function and are never touched here.

Run: python -m pipeline.yc_sync   (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)
"""

from __future__ import annotations

import logging
import os
import re
import sys
from datetime import UTC, datetime
from typing import Any, Iterable

import requests

logger = logging.getLogger(__name__)

SOURCE_URL = "https://yc-oss.github.io/api/companies/hiring.json"
BATCH_SIZE = 200
_SEASON_MONTH = {"winter": 1, "spring": 3, "summer": 6, "fall": 9, "autumn": 9}


def parse_batch_date(batch: str | None) -> str | None:
    match = re.fullmatch(r"\s*(winter|spring|summer|fall|autumn)\s+(\d{4})\s*", batch or "", re.IGNORECASE)
    if not match:
        return None
    return f"{int(match.group(2)):04d}-{_SEASON_MONTH[match.group(1).lower()]:02d}-01"


def domain_from_website(url: str | None) -> str:
    value = (url or "").strip().lower()
    if not value:
        return ""
    value = re.sub(r"^[a-z]+://", "", value)
    host = value.split("/", 1)[0].split("?", 1)[0].split(":", 1)[0]
    return host[4:] if host.startswith("www.") else host


def _text(value: Any) -> str:
    return str(value or "").strip()


def _http_url(value: Any) -> str | None:
    """Websites become hrefs in the app, so only absolute http(s) URLs are kept."""
    text = _text(value)
    if not re.match(r"^https?://[^/\s]", text, re.IGNORECASE):
        return None
    return text


def _list(value: Any) -> list[str]:
    return [str(item) for item in value] if isinstance(value, list) else []


def map_company(raw: dict[str, Any]) -> dict[str, Any] | None:
    company_id = raw.get("id")
    name = _text(raw.get("name"))
    if company_id in (None, "") or not name:
        return None
    # The column is NOT NULL DEFAULT '', so a missing or unsafe website is stored as "".
    website = _http_url(raw.get("website")) or ""
    team_size = raw.get("team_size")
    return {
        "id": str(company_id),
        "slug": _text(raw.get("slug")) or str(company_id),
        "name": name,
        "website": website,
        "domain": domain_from_website(website),
        "one_liner": _text(raw.get("one_liner")),
        "batch": _text(raw.get("batch")),
        "batch_date": parse_batch_date(raw.get("batch")),
        "team_size": team_size if isinstance(team_size, int) else None,
        "locations": _text(raw.get("all_locations")),
        "regions": _list(raw.get("regions")),
        "tags": _list(raw.get("tags")),
        "industry": _text(raw.get("industry")),
        "is_hiring": bool(raw.get("isHiring", True)),
        "logo_url": _text(raw.get("small_logo_thumb_url")) or None,
    }


def _chunks(items: list[Any], size: int) -> Iterable[list[Any]]:
    for start in range(0, len(items), size):
        yield items[start : start + size]


def sync(client: Any, companies: list[dict[str, Any]], *, now: datetime) -> dict[str, int]:
    stamp = now.isoformat()
    rows = [row for row in (map_company(raw) for raw in companies) if row]
    for row in rows:
        row["updated_at"] = stamp
    for chunk in _chunks(rows, BATCH_SIZE):
        client.table("startups").upsert(chunk, on_conflict="id").execute()

    listed = {row["id"] for row in rows}
    existing = client.table("startups").select("id").eq("is_hiring", True).execute().data or []
    gone = sorted(str(item["id"]) for item in existing if str(item["id"]) not in listed)
    for chunk in _chunks(gone, BATCH_SIZE):
        client.table("startups").update({"is_hiring": False, "updated_at": stamp}).in_("id", chunk).execute()
    return {"upserted": len(rows), "unlisted": len(gone)}


def main() -> int:
    logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        logger.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required")
        return 1
    from supabase import create_client

    response = requests.get(SOURCE_URL, timeout=60, headers={"User-Agent": "swejobs-yc-sync/1.0"})
    response.raise_for_status()
    companies = response.json()
    if not isinstance(companies, list) or len(companies) < 100:
        # A broken or truncated download must not mark every company as no longer hiring.
        logger.error("Unexpected YC dataset (%s items); skipping", len(companies) if isinstance(companies, list) else "?")
        return 1
    result = sync(create_client(url, key), companies, now=datetime.now(UTC))
    logger.info("YC sync done: %s", result)
    return 0


if __name__ == "__main__":
    sys.exit(main())
