"""One bounded worker cycle. GitHub Actions (ingest.yml) runs it via `python -m pipeline.main run-cycle`."""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta
from typing import Any

from .ad_details import PER_RUN, close_taken_down_workday_ads, fill_missing_ad_texts
from .jobtech_liveness import check_jobtech_liveness
from .skill_tags import refresh_skill_tags
from .v3_runtime import recalculate_user_ranking, send_alerts

logger = logging.getLogger(__name__)


def _parse_state_datetime(raw_value: str | None) -> datetime | None:
    if not raw_value:
        return None
    try:
        parsed = datetime.fromisoformat(str(raw_value).replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            return parsed.replace(tzinfo=UTC)
        return parsed.astimezone(UTC)
    except ValueError:
        return None


def maybe_send_alerts(pipeline: Any) -> dict[str, Any]:
    storage = getattr(pipeline, "storage", None)
    if storage is None:
        return {"status": "skipped", "reason": "no_storage"}

    state = storage.get_ingestion_state(["alerts:last_daily_at", "alerts:last_weekly_at"])
    now = datetime.now(UTC)
    report: dict[str, Any] = {"status": "skipped", "daily": None, "weekly": None}
    state_updates: dict[str, str] = {}

    last_daily = _parse_state_datetime(state.get("alerts:last_daily_at"))
    if last_daily is None or now - last_daily >= timedelta(hours=24):
        report["daily"] = send_alerts(storage, frequency="daily")
        state_updates["alerts:last_daily_at"] = now.isoformat()

    last_weekly = _parse_state_datetime(state.get("alerts:last_weekly_at"))
    if last_weekly is None or now - last_weekly >= timedelta(days=7):
        report["weekly"] = send_alerts(storage, frequency="weekly")
        state_updates["alerts:last_weekly_at"] = now.isoformat()

    if not state_updates:
        return report

    storage.upsert_ingestion_state(state_updates)
    report["status"] = "applied"
    logger.info(
        "Saved-search alerts complete. daily=%s weekly=%s",
        report.get("daily"),
        report.get("weekly"),
    )
    return report


def maybe_recalculate_user_ranking(pipeline: Any, *, interval_hours: int = 24) -> bool:
    storage = getattr(pipeline, "storage", None)
    if storage is None:
        return False
    state_key = "last_user_ranking_recalculation_at"
    state = storage.get_ingestion_state([state_key])
    raw_last_run = state.get(state_key)
    last_run = _parse_state_datetime(raw_last_run)
    if last_run is not None and datetime.now(UTC) - last_run < timedelta(hours=max(1, interval_hours)):
        return False

    report = recalculate_user_ranking(storage, lookback_days=90, apply=True)
    storage.upsert_ingestion_state({state_key: datetime.now(UTC).isoformat()})
    logger.info(
        "User ranking recalculation complete. rows_scanned=%s users=%s applied=%s",
        report.get("rows_scanned", 0),
        report.get("users_computed", 0),
        report.get("applied_count", 0),
    )
    return True


def _next_worker_cycle(pipeline: Any) -> int:
    storage = getattr(pipeline, "storage", None)
    if storage is None:
        return 1
    try:
        state = storage.get_ingestion_state(["worker:ats_cycle_count"])
        current = int(state.get("worker:ats_cycle_count") or 0)
    except Exception:
        current = 0
    next_cycle = current + 1
    try:
        storage.upsert_ingestion_state({"worker:ats_cycle_count": str(next_cycle)})
    except Exception:
        logger.warning("Failed to persist worker cycle counter", exc_info=True)
    return next_cycle


def run_ats_only_cycle(
    pipeline: Any,
    *,
    max_rows: int,
    max_http: int,
    jobtech_topup_enabled: bool = False,
    jobtech_topup_limit: int = 100,
    jobtech_topup_interval_cycles: int = 6,
    jobtech_topup_since_days: int = 21,
    jobtech_topup_max_age_days: int = 21,
    nav_enabled: bool = False,
    nav_http_budget: int = 25,
    arbeitnow_enabled: bool = False,
    himalayas_enabled: bool = False,
    hn_hiring_enabled: bool = False,
    jobtech_liveness_batch: int = 60,
) -> dict[str, Any]:
    report: dict[str, Any] = {}
    cycle_count = _next_worker_cycle(pipeline)
    report["cycle_count"] = cycle_count

    try:
        report["deadline_expiry"] = pipeline.maybe_expire_jobs_past_deadline()
    except Exception as exc:  # noqa: BLE001
        report["deadline_expiry_error"] = str(exc)
        logger.exception("ATS worker deadline_expiry unexpectedly failed: %s", exc)

    storage_for_liveness = getattr(pipeline, "storage", None)
    if storage_for_liveness is not None and hasattr(storage_for_liveness, "fetch_active_jobtech_after"):
        try:
            report["jobtech_liveness"] = check_jobtech_liveness(storage_for_liveness, batch_size=jobtech_liveness_batch)
        except Exception as exc:  # noqa: BLE001
            report["jobtech_liveness_error"] = str(exc)
            logger.exception("JobTech liveness check failed: %s", exc)

    # Workday allows a runner only a few calls. The company lists would use them all, so the few ad texts go first.
    text_storage = getattr(pipeline, "storage", None)
    if hasattr(text_storage, "fetch_active_ads_without_text"):
        try:
            report["workday_ad_texts"] = fill_missing_ad_texts(pipeline, limits={"workday": PER_RUN["workday"]})
        except Exception as exc:  # noqa: BLE001
            report["workday_ad_texts_error"] = str(exc)
            logger.exception("ATS worker workday ad texts unexpectedly failed: %s", exc)

    try:
        if bool(getattr(pipeline, "over_storage_budget", lambda: False)()):
            report["company_feeds_skipped"] = "active_job_budget"
            logger.warning("ATS sync skipped because active-job budget is already reached")
        else:
            # Resume after the last feed fetched last run, so every feed gets its turn.
            feed_report = pipeline.run_company_feed_cycle(max_rows=max_rows, max_http=max_http)
            report["company_feeds"] = feed_report
            feed_results = feed_report.get("feed_results") or []
            failure_statuses = {"error", "http_error", "persist_error"}
            failures = [row for row in feed_results if str(row.get("status") or "") in failure_statuses]
            auto_disabled = [
                row for row in feed_results if str(row.get("status") or "") == "skipped_auto_disabled"
            ]
            feed_report["actual_failure_count"] = len(failures)
            feed_report["auto_disabled_count"] = len(auto_disabled)
            storage = getattr(pipeline, "storage", None)
            if storage is not None:
                storage.upsert_ingestion_state(
                    {
                        "worker:last_success_at": datetime.now(UTC).isoformat(),
                        "worker:last_feed_failure_count": str(len(failures)),
                        "worker:last_feed_failures": ",".join(str(row.get("feed_key") or "") for row in failures[:20]),
                        "worker:last_feed_auto_disabled_count": str(len(auto_disabled)),
                    }
                )
            logger.info(
                "ATS sync complete. processed_rows=%s target_rows=%s http_requests=%s feeds_run=%s failures=%s auto_disabled=%s",
                feed_report.get("processed_rows", 0),
                feed_report.get("target_rows", 0),
                feed_report.get("http_requests", 0),
                feed_report.get("feeds_run", 0),
                len(failures),
                len(auto_disabled),
            )
    except Exception as exc:  # noqa: BLE001
        report["company_feeds_error"] = str(exc)
        logger.exception("ATS sync unexpectedly failed: %s", exc)

    # Jobs whose board lists no ad text get it from the employer's ad page, and older jobs get the newer skill tags.
    if hasattr(text_storage, "fetch_active_ads_without_text"):
        other_boards = {provider: limit for provider, limit in PER_RUN.items() if provider != "workday"}
        for step, operation in (
            ("ad_texts", lambda target: fill_missing_ad_texts(target, limits=other_boards)),
            ("skill_tags", refresh_skill_tags),
            ("workday_checks", close_taken_down_workday_ads),
        ):
            try:
                report[step] = operation(pipeline)
            except Exception as exc:  # noqa: BLE001
                report[f"{step}_error"] = str(exc)
                logger.exception("ATS worker %s unexpectedly failed: %s", step, exc)

    # NAV (Norway) has its own small request budget and never counts toward feed auto-disable.
    if not nav_enabled:
        report["nav"] = {"status": "disabled"}
    elif bool(getattr(pipeline, "over_storage_budget", lambda: False)()):
        report["nav"] = {"status": "skipped_active_job_budget"}
    else:
        try:
            report["nav"] = pipeline.run_nav_once(max_http=max(2, int(nav_http_budget)))
        except Exception as exc:  # noqa: BLE001
            report["nav_error"] = str(exc)
            logger.exception("ATS worker nav unexpectedly failed: %s", exc)

    # Arbeitnow visa lane: one request, at most 20 saved, never counts toward feed auto-disable.
    if not arbeitnow_enabled:
        report["arbeitnow"] = {"status": "disabled"}
    elif bool(getattr(pipeline, "over_storage_budget", lambda: False)()):
        report["arbeitnow"] = {"status": "skipped_active_job_budget"}
    else:
        try:
            report["arbeitnow"] = pipeline.run_arbeitnow_once(max_keep=20)
        except Exception as exc:  # noqa: BLE001
            report["arbeitnow_error"] = str(exc)
            logger.exception("ATS worker arbeitnow unexpectedly failed: %s", exc)

    # Remote roles hireable from Sweden (Himalayas) and HN's monthly "Who is hiring?" thread: a few requests
    # each, at most 40 saved per run, never counted toward feed auto-disable.
    for lane, enabled, run in (
        ("himalayas", himalayas_enabled, "run_himalayas_once"),
        ("hn_hiring", hn_hiring_enabled, "run_hn_hiring_once"),
    ):
        if not enabled:
            report[lane] = {"status": "disabled"}
        elif bool(getattr(pipeline, "over_storage_budget", lambda: False)()):
            report[lane] = {"status": "skipped_active_job_budget"}
        else:
            try:
                report[lane] = getattr(pipeline, run)(max_keep=40)
            except Exception as exc:  # noqa: BLE001
                report[f"{lane}_error"] = str(exc)
                logger.exception("ATS worker %s unexpectedly failed: %s", lane, exc)

    if jobtech_topup_enabled:
        interval = max(1, int(jobtech_topup_interval_cycles))
        if cycle_count % interval != 0:
            report["jobtech_topup"] = {"status": "skipped_interval", "cycle_count": cycle_count, "interval": interval}
        elif bool(getattr(pipeline, "over_storage_budget", lambda: False)()):
            report["jobtech_topup"] = {"status": "skipped_active_job_budget"}
        else:
            try:
                report["jobtech_topup"] = pipeline.run_jobtech_topup(
                    limit=max(1, int(jobtech_topup_limit)),
                    apply=True,
                    since_days=max(1, int(jobtech_topup_since_days)),
                    max_age_days=max(1, int(jobtech_topup_max_age_days)),
                )
            except Exception as exc:  # noqa: BLE001
                report["jobtech_topup_error"] = str(exc)
                logger.exception("ATS worker jobtech_topup unexpectedly failed: %s", exc)
    else:
        report["jobtech_topup"] = {"status": "disabled"}

    for report_key, operation in (
        ("translation", pipeline.maybe_translate_jobs),
        ("compaction", pipeline.maybe_run_compaction),
        ("alerts", lambda: maybe_send_alerts(pipeline)),
        ("user_ranking", lambda: maybe_recalculate_user_ranking(pipeline)),
    ):
        try:
            report[report_key] = operation()
        except Exception as exc:  # noqa: BLE001
            report[f"{report_key}_error"] = str(exc)
            logger.exception("ATS worker %s unexpectedly failed: %s", report_key, exc)

    return report
