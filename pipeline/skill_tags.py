"""Give jobs already stored the skill tags a newer extract_tags() finds.

Unchanged jobs are skipped on every import, so a longer skill list would only reach new ads. Raise
TAGS_VERSION when extract_tags() learns new skills: each run then goes through a batch of open jobs, adding
tags and never removing any, until all are done.
"""

from __future__ import annotations

from typing import Any

from .normalize import extract_tags

TAGS_VERSION = "2026-12-29"
BATCH = 200
BATCHES_PER_RUN = 4


def refresh_skill_tags(pipeline: Any) -> dict[str, Any]:
    storage = pipeline.storage
    key = f"skill_tags:{TAGS_VERSION}:last_id"
    cursor = str(storage.get_ingestion_state([key]).get(key) or "0")
    if cursor == "done":
        return {"status": "done"}
    after, checked = int(cursor), 0
    for _ in range(BATCHES_PER_RUN):
        rows = storage.fetch_jobs_raw_batch(after_id=after, limit=BATCH, active_only=True)
        tags = {
            int(row["id"]): extract_tags({}, str(row.get("headline") or ""), str(row.get("description") or ""))
            for row in rows
        }
        storage.replace_job_tags({job_id: found for job_id, found in tags.items() if found}, keep_existing=True)
        checked += len(rows)
        if len(rows) < BATCH:
            storage.upsert_ingestion_state({key: "done"})
            return {"status": "done", "checked": checked}
        after = int(rows[-1]["id"])
        storage.upsert_ingestion_state({key: str(after)})
    return {"status": "in_progress", "checked": checked}
