"""Take down Platsbanken (JobTech) ads that were removed before their deadline.

The worker never polls JobTech's stream, so an ad the employer closes early stayed active until its
deadline (44 of 186 on 2026-12-15). Each run checks a small batch of active JobTech ads, one by one,
against JobSearch's public ad endpoint, rotating by id so every ad is checked every few runs.
404 or "removed": true means gone. Anything else (timeouts, 5xx) keeps the ad.
"""

from __future__ import annotations

import logging
import os
from datetime import UTC, datetime
from typing import Any, Callable

import requests

logger = logging.getLogger(__name__)

AD_URL = "https://jobsearch.api.jobtechdev.se/ad/{ad_id}"
CURSOR_KEY = "jobtech_liveness:last_id"


def _is_gone(response: Any) -> bool | None:
    """True if the ad is gone, False if live, None if we could not tell."""
    if response.status_code == 404:
        return True
    if response.status_code != 200:
        return None
    try:
        return bool(response.json().get("removed"))
    except ValueError:
        return None


def check_jobtech_liveness(
    storage: Any,
    *,
    batch_size: int = 60,
    get: Callable[..., Any] | None = None,
    timeout_seconds: float = 15.0,
) -> dict[str, Any]:
    get = get or requests.get
    state = storage.get_ingestion_state([CURSOR_KEY])
    try:
        after_id = int(state.get(CURSOR_KEY) or 0)
    except ValueError:
        after_id = 0
    batch = storage.fetch_active_jobtech_after(after_id=after_id, limit=batch_size)
    if len(batch) < batch_size and after_id:
        # Reached the end: carry on from the start so the batch stays full.
        seen = {int(row["id"]) for row in batch}
        batch += [row for row in storage.fetch_active_jobtech_after(after_id=0, limit=batch_size - len(batch))
                  if int(row["id"]) not in seen and int(row["id"]) <= after_id]

    headers = {"accept": "application/json", "User-Agent": "swejobs-pipeline"}
    if os.getenv("JOBTECH_API_KEY"):
        headers["api-key"] = os.environ["JOBTECH_API_KEY"]

    gone: list[dict[str, Any]] = []
    checked = 0
    status = "ok"
    last_id = after_id
    for row in batch:
        ad_id = int(row["id"])
        try:
            response = get(AD_URL.format(ad_id=ad_id), headers=headers, timeout=timeout_seconds)
        except Exception as exc:  # noqa: BLE001
            logger.info("JobTech liveness check failed for %s: %s", ad_id, exc)
            checked += 1
            last_id = ad_id
            continue
        if response.status_code == 429:
            status = "rate_limited"
            break
        checked += 1
        last_id = ad_id
        if _is_gone(response):
            gone.append(row)

    if gone:
        removed_at = datetime.now(UTC).isoformat()
        storage.deactivate_jobs([int(row["id"]) for row in gone], removed_at=removed_at)
        storage.insert_job_events(
            [
                {"job_id": int(row["id"]), "event_type": "removed", "event_time": removed_at,
                 "payload_hash": row.get("payload_hash")}
                for row in gone
            ]
        )
    storage.upsert_ingestion_state({CURSOR_KEY: str(last_id)})
    return {"status": status, "checked": checked, "removed": len(gone)}
