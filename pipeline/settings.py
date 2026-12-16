from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


def load_env_file(path: str | os.PathLike[str] | None = None) -> int:
    """Load KEY=VALUE pairs from a local .env file into os.environ (stdlib only, any OS).

    Variables already set in the environment win, so GitHub Actions secrets and shell
    exports are never overridden. A missing file is a no-op. Returns the count loaded.
    """
    env_path = Path(path) if path is not None else REPO_ROOT / ".env"
    if not env_path.is_file():
        return 0
    loaded = 0
    for raw_line in env_path.read_text(encoding="utf-8-sig").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[len("export ") :].lstrip()
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {'"', "'"}:
            value = value[1:-1]
        elif " #" in value:
            value = value.split(" #", 1)[0].rstrip()
        if key and key not in os.environ:
            os.environ[key] = value
            loaded += 1
    return loaded


@dataclass(frozen=True)
class Settings:
    supabase_url: str
    supabase_service_role_key: str
    jobtech_api_key: str | None
    worker_mode: str
    ats_sync_interval_seconds: int
    ats_sync_http_budget: int
    ats_sync_row_budget: int
    poll_seconds: int
    digest_window_days: int
    digest_refresh_minutes: int
    timezone: str
    log_level: str
    target_profile_path: str
    request_timeout_seconds: int
    batch_size: int
    jobtech_snapshot_url: str
    jobtech_stream_url: str
    jobtech_search_url: str
    jobtech_search_region: str | None
    jobtech_taxonomy_url: str
    enable_company_feeds: bool
    company_feed_config_path: str
    feed_interval_polls: int
    feed_http_budget: int
    feed_row_budget: int
    feed_consecutive_miss_threshold: int
    stream_reset_stale_cursor_hours: int
    compaction_interval_hours: int
    compaction_raw_json_days: int
    compaction_inactive_job_days: int
    compaction_job_event_days: int
    compaction_weekly_digest_days: int
    compaction_in_app_alert_unread_days: int
    compaction_in_app_alert_read_days: int
    max_active_jobs: int
    jobtech_topup_enabled: bool
    jobtech_topup_limit: int
    jobtech_topup_interval_cycles: int
    jobtech_topup_since_days: int
    jobtech_topup_max_age_days: int
    jobtech_topup_no_deadline_ttl_days: int
    nav_enabled: bool
    nav_http_budget: int
    arbeitnow_enabled: bool
    himalayas_enabled: bool
    hn_hiring_enabled: bool
    enable_translation: bool
    translation_provider: str
    translation_api_key: str
    translation_api_url: str
    translation_interval_polls: int
    translation_batch_size: int
    translation_max_chars: int
    translation_timeout_seconds: int
    store_raw_json: bool = False
    max_db_size_mb: int = 350


def _required(name: str) -> str:
    value = os.getenv(name)
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def _bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def load_settings() -> Settings:
    worker_mode = os.getenv("WORKER_MODE", "ats_only").strip().lower()
    if worker_mode not in {"ats_only", "jobtech_poll"}:
        raise RuntimeError("WORKER_MODE must be one of: ats_only, jobtech_poll")

    translation_provider = os.getenv("TRANSLATION_PROVIDER", "google_cloud").strip().lower()
    translation_api_url = os.getenv("TRANSLATION_API_URL", "").strip()
    if not translation_api_url:
        translation_api_url = (
            "https://translate.googleapis.com/translate_a/single"
            if translation_provider in {"google_free", "google_free_web", "gtx"}
            else "https://translation.googleapis.com/language/translate/v2"
        )

    return Settings(
        supabase_url=_required("SUPABASE_URL"),
        supabase_service_role_key=_required("SUPABASE_SERVICE_ROLE_KEY"),
        jobtech_api_key=os.getenv("JOBTECH_API_KEY"),
        worker_mode=worker_mode,
        ats_sync_interval_seconds=max(60, int(os.getenv("ATS_SYNC_INTERVAL_SECONDS", "3600"))),
        ats_sync_http_budget=max(1, int(os.getenv("ATS_SYNC_HTTP_BUDGET", "100"))),
        ats_sync_row_budget=max(1, int(os.getenv("ATS_SYNC_ROW_BUDGET", "2000"))),
        poll_seconds=int(os.getenv("POLL_SECONDS", "60")),
        digest_window_days=int(os.getenv("DIGEST_WINDOW_DAYS", "30")),
        digest_refresh_minutes=int(os.getenv("DIGEST_REFRESH_MINUTES", "60")),
        timezone=os.getenv("TZ", "Europe/Stockholm"),
        log_level=os.getenv("LOG_LEVEL", "INFO").upper(),
        target_profile_path=os.getenv("TARGET_PROFILE_PATH", "pipeline/config/target_profile.yaml"),
        request_timeout_seconds=int(os.getenv("REQUEST_TIMEOUT_SECONDS", "30")),
        batch_size=int(os.getenv("BATCH_SIZE", "200")),
        jobtech_snapshot_url=os.getenv("JOBTECH_SNAPSHOT_URL", "https://jobstream.api.jobtechdev.se/v2/snapshot"),
        jobtech_stream_url=os.getenv("JOBTECH_STREAM_URL", "https://jobstream.api.jobtechdev.se/v2/stream"),
        jobtech_search_url=os.getenv("JOBTECH_SEARCH_URL", "https://jobsearch.api.jobtechdev.se/search"),
        jobtech_search_region=os.getenv("JOBTECH_SEARCH_REGION", "").strip() or None,
        jobtech_taxonomy_url=os.getenv(
            "JOBTECH_TAXONOMY_URL",
            "https://taxonomy.api.jobtechdev.se/v1/taxonomy/main/concepts",
        ),
        enable_company_feeds=_bool("ENABLE_COMPANY_FEEDS", False),
        company_feed_config_path=os.getenv("COMPANY_FEED_CONFIG_PATH", "pipeline/config/company_feeds.yaml"),
        feed_interval_polls=int(os.getenv("FEED_INTERVAL_POLLS", "5")),
        feed_http_budget=int(os.getenv("FEED_HTTP_BUDGET", "3")),
        feed_row_budget=int(os.getenv("FEED_ROW_BUDGET", "40")),
        feed_consecutive_miss_threshold=int(os.getenv("FEED_CONSECUTIVE_MISS_THRESHOLD", "10")),
        stream_reset_stale_cursor_hours=int(os.getenv("STREAM_RESET_STALE_CURSOR_HOURS", "24")),
        compaction_interval_hours=int(os.getenv("COMPACTION_INTERVAL_HOURS", "24")),
        compaction_raw_json_days=int(os.getenv("COMPACTION_RAW_JSON_DAYS", "2")),
        compaction_inactive_job_days=int(os.getenv("COMPACTION_INACTIVE_JOB_DAYS", "7")),
        compaction_job_event_days=int(os.getenv("COMPACTION_JOB_EVENT_DAYS", "14")),
        compaction_weekly_digest_days=int(os.getenv("COMPACTION_WEEKLY_DIGEST_DAYS", "180")),
        compaction_in_app_alert_unread_days=int(os.getenv("COMPACTION_IN_APP_ALERT_UNREAD_DAYS", "90")),
        compaction_in_app_alert_read_days=int(os.getenv("COMPACTION_IN_APP_ALERT_READ_DAYS", "30")),
        max_active_jobs=max(1, int(os.getenv("MAX_ACTIVE_JOBS", "2000"))),
        store_raw_json=_bool("STORE_RAW_JSON", False),
        max_db_size_mb=max(50, int(os.getenv("MAX_DB_SIZE_MB", "350"))),
        jobtech_topup_enabled=_bool("JOBTECH_TOPUP_ENABLED", False),
        jobtech_topup_limit=max(1, int(os.getenv("JOBTECH_TOPUP_LIMIT", "100"))),
        jobtech_topup_interval_cycles=max(1, int(os.getenv("JOBTECH_TOPUP_INTERVAL_CYCLES", "6"))),
        jobtech_topup_since_days=max(1, int(os.getenv("JOBTECH_TOPUP_SINCE_DAYS", "21"))),
        jobtech_topup_max_age_days=max(1, int(os.getenv("JOBTECH_TOPUP_MAX_AGE_DAYS", "21"))),
        jobtech_topup_no_deadline_ttl_days=max(1, int(os.getenv("JOBTECH_TOPUP_NO_DEADLINE_TTL_DAYS", "30"))),
        nav_enabled=_bool("NAV_ENABLED", False),
        nav_http_budget=max(2, int(os.getenv("NAV_HTTP_BUDGET", "25"))),
        arbeitnow_enabled=_bool("ARBEITNOW_ENABLED", False),
        himalayas_enabled=_bool("HIMALAYAS_ENABLED", False),
        hn_hiring_enabled=_bool("HN_HIRING_ENABLED", False),
        enable_translation=_bool("ENABLE_TRANSLATION", False),
        translation_provider=translation_provider,
        translation_api_key=os.getenv("TRANSLATION_API_KEY", "").strip(),
        translation_api_url=translation_api_url,
        translation_interval_polls=int(os.getenv("TRANSLATION_INTERVAL_POLLS", "10")),
        translation_batch_size=int(os.getenv("TRANSLATION_BATCH_SIZE", "20")),
        translation_max_chars=int(os.getenv("TRANSLATION_MAX_CHARS", "4000")),
        translation_timeout_seconds=int(os.getenv("TRANSLATION_TIMEOUT_SECONDS", "20")),
    )
