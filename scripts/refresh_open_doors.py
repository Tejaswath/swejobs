"""Refresh src/data/openDoors.json: employers who advertised junior software roles in English (rerun monthly).

    .venv/Scripts/python scripts/refresh_open_doors.py

Reads the last 12 months of Data/IT ads from JobTech's open historical API (every ad on Platsbanken, closed ones
too), runs them through SweJobs' own rules, and keeps the employers, not the ads. No contact details are read or
saved, and people trading under their own name are left out. Takes about 10 minutes.
"""
from __future__ import annotations

import json
import logging
import re
import sys
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import requests

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from pipeline.classify import ad_language, classify_job  # noqa: E402
from pipeline.normalize import extract_tags, normalize_job  # noqa: E402

API = "https://historical.api.jobtechdev.se/search"
DATA_IT = "apaJ_2ja_LuF"
PAGE = 100
MAX_OFFSET = 2000  # the API's limit, so a year is read week by week
OUT = ROOT / "src/data/openDoors.json"

SENIOR = re.compile(r"\b(?:senior|sr|lead|principal|staff|architect|arkitekt|manager|chef|expert|erfar\w*|head of)\b", re.I)
AGENCY = re.compile(
    r"bemanning|rekryter|recruit|staffing|\bbrand & recruit|academic ?work|randstad|experis|manpower|adecco|avaron|incluso|veritaz|"
    r"hirely|skillhuset|friday v|professional galaxy|techrytera|cyberway|semicon service|integro consulting|nordic investin|"
    r"i-ray|emagine|ework|a society|wise it|jobbusters|studentconsulting|poolia|tng group|nexer recruit|agile resources",
    re.I,
)


def is_agency(name: str) -> bool:
    return bool(AGENCY.search(name or ""))


def is_sole_trader(org: str | None) -> bool:
    """A Swedish sole trader's number is a personal number, whose third digit (the month) is 0 or 1."""
    digits = re.sub(r"\D", "", org or "")
    return len(digits) != 10 or digits[2] in "01"


def early_role(ad: dict[str, Any]) -> bool:
    """A software role in English that says it takes someone early in their career."""
    if not ad["target"] or ad["lang"] != "en" or ad["swedish"] or ad["restricted"] or SENIOR.search(ad["title"] or ""):
        return False
    years = ad["years"]
    if ad["stage"] == "senior" or (years is not None and years > 2):
        return False
    return years is not None or ad["stage"] in {"junior", "graduate", "trainee"}


def _unique(values: list[str | None], limit: int) -> list[str]:
    seen: dict[str, str] = {}
    for value in values:
        text = re.sub(r"\s+", " ", value or "").strip()
        if text:
            seen.setdefault(text.lower(), text)
    return list(seen.values())[:limit]


def group_employers(ads: list[dict[str, Any]]) -> list[dict[str, Any]]:
    by_org: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for ad in ads:
        if early_role(ad) and not is_sole_trader(ad["org"]):
            by_org[ad["org"]].append(ad)
    doors = []
    for rows in by_org.values():
        rows.sort(key=lambda ad: ad["date"], reverse=True)
        name = next((ad["employer"] for ad in rows if ad["employer"] and not ad["employer"].isupper()), rows[0]["employer"])
        if not name:
            continue
        doors.append({
            "name": name,
            "roles": len(rows),
            "last": rows[0]["date"],
            "titles": _unique([ad["title"] for ad in rows], 3),
            "cities": _unique([ad["city"] for ad in rows], 3),
            "skills": sorted({tag for ad in rows for tag in ad["tags"]})[:20],
            "agency": is_agency(name),
        })
    return sorted(doors, key=lambda door: (-door["roles"], door["name"].lower()))


def read_ad(hit: dict[str, Any], profile: Any) -> dict[str, Any]:
    text = (hit.get("description") or {}).get("text") or ""
    employer, place = hit.get("employer") or {}, hit.get("workplace_address") or {}
    title = hit.get("headline") or ""
    job, _ = normalize_job({
        "id": hit.get("original_id") or hit["id"], "headline": title, "description": text, "employer": {"name": employer.get("name")},
        "workplace_address": place, "publication_date": hit["publication_date"], "source_kind": "jobtech", "source_name": "jobtech",
    })
    result = classify_job(job, profile)
    return {
        "id": hit.get("original_id") or hit["id"], "title": title, "employer": employer.get("name"), "org": employer.get("organization_number"),
        "date": hit["publication_date"][:10], "city": place.get("municipality"), "lang": ad_language(title, text),
        "swedish": result.swedish_required, "restricted": result.citizenship_required or result.security_clearance_required,
        "years": result.years_required_min, "stage": result.career_stage, "target": result.is_target_role,
        "tags": extract_tags({}, title, text),
    }


def read_week(start: date, profile: Any, session: requests.Session) -> list[dict[str, Any]]:
    end = start + timedelta(days=7)
    ads: list[dict[str, Any]] = []
    for offset in range(0, MAX_OFFSET, PAGE):
        params = {
            "occupation-field": DATA_IT, "published-after": f"{start}T00:00:00", "published-before": f"{end}T00:00:00",
            "historical-from": str(start), "historical-to": str(end), "limit": PAGE, "offset": offset, "sort": "pubdate-asc",
        }
        for attempt in range(4):
            try:
                response = session.get(API, params=params, timeout=60)
                response.raise_for_status()
                break
            except requests.RequestException:
                if attempt == 3:
                    raise  # a half-read year would quietly drop employers
                time.sleep(2 * (attempt + 1))
        hits = response.json()["hits"]
        ads += [read_ad(hit, profile) for hit in hits]
        if len(hits) < PAGE:
            break
    print(start, len(ads), flush=True)
    return ads


def main() -> None:
    from pipeline.main import load_target_profile

    logging.disable(logging.ERROR)
    profile = load_target_profile(str(ROOT / "pipeline/config/target_profile.yaml"))
    today = date.today()
    first = today - timedelta(days=364)
    weeks = [first + timedelta(days=7 * n) for n in range(53) if first + timedelta(days=7 * n) <= today]
    session = requests.Session()
    with ThreadPoolExecutor(4) as pool:
        ads = {ad["id"]: ad for week in pool.map(lambda start: read_week(start, profile, session), weeks) for ad in week}
    doors = group_employers(list(ads.values()))
    OUT.write_text(
        json.dumps({"from": str(first), "to": str(today), "adsRead": len(ads), "earlyAds": sum(map(early_role, ads.values())),
                    "employers": doors}, ensure_ascii=False, indent=1) + "\n",
        encoding="utf-8", newline="\n",
    )
    print(f"{len(ads)} ads read, {len(doors)} employers written to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
