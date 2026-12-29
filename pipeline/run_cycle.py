"""One-shot ingestion cycle for a scheduler (GitHub Actions): run once, report, exit.

Order: size guard -> deadline expiry + ATS feeds + bounded JobTech top-up (run_ats_only_cycle)
-> retention -> size after. Exit code is non-zero when something needs a human:
  2  database above MAX_DB_SIZE_MB (ingestion skipped, expiry/retention still ran)
  1  a step crashed, or every attempted feed failed
Individual dead feeds (404 etc.) are reported but do not fail the run.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Any

from .worker import run_ats_only_cycle

logger = logging.getLogger(__name__)

EXIT_OK = 0
EXIT_FAILED = 1
EXIT_OVER_SIZE = 2

_FEED_FAILURE_STATUSES = {"error", "http_error", "persist_error"}


def _mb(value: Any) -> float | None:
    try:
        return round(int(value) / (1024 * 1024), 1)
    except (TypeError, ValueError):
        return None


def run_cycle(pipeline: Any, settings: Any) -> tuple[dict[str, Any], int]:
    storage = pipeline.storage
    report: dict[str, Any] = {"exit_code": EXIT_OK, "problems": []}

    size_before = _safe(lambda: storage.db_size_report(), report, "size_before")
    report["db_mb_before"] = _mb((size_before or {}).get("database_bytes"))
    over_size = report["db_mb_before"] is not None and report["db_mb_before"] > settings.max_db_size_mb
    if size_before is None:
        report["problems"].append("db_size_report() missing: apply migration 20261208120000 (guard inactive)")

    if over_size:
        report["problems"].append(
            f"Database is {report['db_mb_before']} MB, above the {settings.max_db_size_mb} MB guard: ingestion skipped"
        )
        report["deadline_expiry"] = _safe(lambda: pipeline.maybe_expire_jobs_past_deadline(), report, "deadline_expiry")
    else:
        report["cycle"] = run_ats_only_cycle(
            pipeline,
            max_rows=settings.ats_sync_row_budget,
            max_http=settings.ats_sync_http_budget,
            jobtech_topup_enabled=settings.jobtech_topup_enabled,
            jobtech_topup_limit=settings.jobtech_topup_limit,
            jobtech_topup_interval_cycles=settings.jobtech_topup_interval_cycles,
            jobtech_topup_since_days=settings.jobtech_topup_since_days,
            jobtech_topup_max_age_days=settings.jobtech_topup_max_age_days,
            nav_enabled=getattr(settings, "nav_enabled", False),
            nav_http_budget=getattr(settings, "nav_http_budget", 25),
            arbeitnow_enabled=getattr(settings, "arbeitnow_enabled", False),
            himalayas_enabled=getattr(settings, "himalayas_enabled", False),
            hn_hiring_enabled=getattr(settings, "hn_hiring_enabled", False),
        )
        # Platsbanken ads whose employer posting is gone (Ericsson's site then shows an unrelated job).
        # Best effort: a failed check is logged and never fails the run.
        try:
            report["closed_postings"] = pipeline.deactivate_closed_employer_postings()
        except Exception as exc:  # noqa: BLE001
            logger.warning("closed-posting check skipped: %s", exc)
            report["closed_postings"] = {"skipped": str(exc)[:200]}

    retention = _safe(lambda: storage.run_retention(), report, "retention")
    if retention is None and "retention_error" not in report:
        report["problems"].append("run_retention() missing: apply migration 20261208120000 (Python compaction used)")
    report["retention"] = retention

    size_after = _safe(lambda: storage.db_size_report(), report, "size_after")
    report["db_mb_after"] = _mb((size_after or {}).get("database_bytes"))
    report["largest_tables"] = [
        {"table": row.get("table"), "mb": _mb(row.get("bytes"))} for row in ((size_after or {}).get("tables") or [])[:5]
    ]

    cycle = report.get("cycle") or {}
    feeds = cycle.get("company_feeds") or {}
    feed_results = feeds.get("feed_results") or []
    attempted = [row for row in feed_results if not str(row.get("status") or "").startswith("skipped")]
    failed = [row for row in attempted if str(row.get("status") or "") in _FEED_FAILURE_STATUSES]
    report["feeds"] = {
        "attempted": len(attempted),
        "failed": [{"feed": row.get("feed_key"), "status": row.get("status"), "http": row.get("http_status")} for row in failed],
        "auto_disabled": feeds.get("auto_disabled_count", 0),
        "rows_seen": feeds.get("processed_rows", 0),
        "rows_written": feeds.get("written_rows", 0),
    }
    topup = cycle.get("jobtech_topup") or {}
    report["jobtech"] = {
        "status": topup.get("status"),
        "fetched": topup.get("fetched"),
        "written": topup.get("written_rows", topup.get("persisted")),
    }
    arbeitnow_report = cycle.get("arbeitnow") or {}
    report["arbeitnow"] = {
        key: arbeitnow_report.get(key) for key in ("status", "error", "ads", "written") if key in arbeitnow_report
    }
    for lane in ("himalayas", "hn_hiring"):
        lane_report = cycle.get(lane) or {}
        report[lane] = {key: lane_report.get(key) for key in ("status", "error", "ads", "written") if key in lane_report}
    nav_report = cycle.get("nav") or {}
    report["nav"] = {key: nav_report.get(key) for key in ("status", "error", "http_requests", "written") if key in nav_report}
    expiry = cycle.get("deadline_expiry") or report.get("deadline_expiry") or {}
    report["expired"] = expiry.get("expired_rows") if isinstance(expiry, dict) else None

    crashed = [key for key in cycle if key.endswith("_error")] + [key for key in report if key.endswith("_error")]
    if crashed:
        report["problems"].append("Steps crashed: " + ", ".join(sorted(crashed)))
    if attempted and len(failed) == len(attempted):
        report["problems"].append("Every attempted company feed failed")
    # In December 2026 this went unnoticed for days, because every run still showed green.
    imports_stopped = cycle.get("company_feeds_skipped") == "active_job_budget"
    if imports_stopped:
        report["problems"].append("No new jobs were imported: the open-ads limit (MAX_ACTIVE_JOBS) is reached")

    if over_size:
        report["exit_code"] = EXIT_OVER_SIZE
    elif crashed or imports_stopped or (attempted and len(failed) == len(attempted)):
        report["exit_code"] = EXIT_FAILED
    return report, int(report["exit_code"])


def _safe(fn, report: dict[str, Any], key: str):
    try:
        return fn()
    except Exception as exc:  # noqa: BLE001
        report[f"{key}_error"] = str(exc)[:300]
        logger.exception("run-cycle step %s failed: %s", key, exc)
        return None


def render_summary(report: dict[str, Any]) -> str:
    status = {EXIT_OK: "✅ OK", EXIT_FAILED: "❌ Failed", EXIT_OVER_SIZE: "🛑 Over size guard"}.get(
        report.get("exit_code"), str(report.get("exit_code"))
    )
    feeds = report.get("feeds") or {}
    jobtech = report.get("jobtech") or {}
    lines = [
        f"## SweJobs ingest: {status}",
        "",
        "| Metric | Value |",
        "|---|---|",
        f"| DB size before → after | {report.get('db_mb_before')} MB → {report.get('db_mb_after')} MB |",
        f"| Feeds attempted / failed | {feeds.get('attempted', 0)} / {len(feeds.get('failed') or [])} |",
        f"| Feed rows seen / written | {feeds.get('rows_seen', 0)} / {feeds.get('rows_written', 0)} |",
        f"| JobTech status / fetched / written | {jobtech.get('status')} / {jobtech.get('fetched')} / {jobtech.get('written')} |",
        f"| Jobs expired | {report.get('expired')} |",
        f"| Retention deleted | {sum((report.get('retention') or {}).values()) if report.get('retention') else 'n/a'} |",
    ]
    if feeds.get("failed"):
        lines += ["", "**Failed feeds:** " + ", ".join(f"`{row['feed']}` ({row['http'] or row['status']})" for row in feeds["failed"])]
    if report.get("largest_tables"):
        lines += ["", "**Largest tables:** " + ", ".join(f"{row['table']} {row['mb']} MB" for row in report["largest_tables"])]
    if report.get("problems"):
        lines += ["", "**Needs attention:**"] + [f"- {problem}" for problem in report["problems"]]
    return "\n".join(lines) + "\n"


def write_outputs(report: dict[str, Any]) -> None:
    print(json.dumps(report, indent=2, default=str))
    summary_path = os.getenv("GITHUB_STEP_SUMMARY")
    if summary_path:
        with open(summary_path, "a", encoding="utf-8") as handle:
            handle.write(render_summary(report))
