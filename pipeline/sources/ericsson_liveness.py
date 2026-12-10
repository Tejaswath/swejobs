"""Is an Ericsson posting still open?

Ericsson posts many Swedish roles on Platsbanken with a jobs.ericsson.com/job-invite/<id> link.
Ericsson sometimes closes the posting before the Platsbanken ad ends, and its careers site then
shows an unrelated job (owner landed on a role in China). Ericsson's public careers search
(the same one its site uses) finds a posting by ID, so we can tell when one has gone.
"""

from __future__ import annotations

import re
from typing import Any, Callable

import httpx

_INVITE_RE = re.compile(r"jobs\.ericsson\.com/(?:job-invite|careers)/(\d{5,})", re.I)
SEARCH_URL = "https://jobs.ericsson.com/api/pcsx/search"


def ericsson_invite_id(url: str | None) -> str | None:
    match = _INVITE_RE.search(url or "")
    return match.group(1) if match else None


def ericsson_posting_exists(
    job_id: str,
    *,
    get: Callable[..., Any] = httpx.get,
    timeout_seconds: float = 15.0,
) -> bool | None:
    """True if open, False if Ericsson no longer lists it, None if we couldn't tell."""
    try:
        response = get(
            SEARCH_URL,
            params={"domain": "ericsson.com", "query": job_id, "start": 0},
            timeout=timeout_seconds,
            headers={"User-Agent": "swejobs-pipeline"},
        )
        if response.status_code != 200:
            return None
        positions = response.json()["data"]["positions"]
    except Exception:  # noqa: BLE001 - any failure means "unknown", never "closed"
        return None
    if not isinstance(positions, list):
        return None
    return any(str(position.get("displayJobId")) == job_id for position in positions if isinstance(position, dict))
