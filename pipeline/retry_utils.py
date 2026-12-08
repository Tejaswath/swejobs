from __future__ import annotations

import logging
import random
import time
from collections.abc import Callable
from typing import TypeVar


T = TypeVar("T")
logger = logging.getLogger(__name__)


# Postgres error classes that retrying cannot fix: 22 = bad data, 23 = integrity (foreign key, unique, not null).
_PERMANENT_SQLSTATE_CLASSES = ("22", "23")


def is_permanent_db_error(exc: BaseException) -> bool:
    """True for database errors that will fail the same way on every retry."""
    code = getattr(exc, "code", None)
    if not code and exc.args and isinstance(exc.args[0], dict):
        code = exc.args[0].get("code")
    return isinstance(code, str) and len(code) == 5 and code[:2] in _PERMANENT_SQLSTATE_CLASSES


def run_with_backoff(
    operation: Callable[[], T],
    *,
    retries: int = 5,
    base_sleep_seconds: float = 1.0,
    max_sleep_seconds: float = 30.0,
    jitter_seconds: float = 0.4,
    retriable_exceptions: tuple[type[BaseException], ...] = (Exception,),
    context: str = "operation",
    should_retry: Callable[[BaseException], bool] | None = None,
) -> T:
    """Run an operation with exponential backoff and jitter."""
    attempt = 0
    while True:
        try:
            return operation()
        except retriable_exceptions as exc:
            if should_retry is not None and not should_retry(exc):
                raise
            attempt += 1
            if attempt > retries:
                logger.error("Retry budget exhausted for %s: %s", context, exc)
                raise

            sleep = min(max_sleep_seconds, base_sleep_seconds * (2 ** (attempt - 1)))
            sleep += random.uniform(0, jitter_seconds)
            logger.warning(
                "Retrying %s after error (attempt %s/%s, sleep=%.2fs): %s",
                context,
                attempt,
                retries,
                sleep,
                exc,
            )
            time.sleep(sleep)
