from __future__ import annotations

from typing import Any

import pytest

from pipeline.sources import ashby
from pipeline.sources.base import CompanyFeed


def _feed(**overrides: Any) -> CompanyFeed:
    values: dict[str, Any] = {
        "feed_key": "legora_ashby",
        "provider": "ashby",
        "slug_or_url": "legora",
        "company_canonical": "legora",
        "display_name": "Legora",
        "enabled": True,
        "priority": 30,
        "location_filters": ("Stockholm", "Sweden"),
        "keywords_any": ("engineer", "developer"),
    }
    values.update(overrides)
    return CompanyFeed(**values)


PAYLOAD = {
    "jobs": [
        {
            "id": "a1",
            "title": "Software Engineer, Platform",
            "location": "Stockholm",
            "secondaryLocations": [],
            "address": {"postalAddress": {"addressLocality": "Stockholm", "addressCountry": "Sweden"}},
            "descriptionPlain": "Build the platform.",
            "jobUrl": "https://jobs.ashbyhq.com/legora/a1",
            "publishedAt": "2026-12-01T10:00:00.000+00:00",
            "isListed": True,
        },
        {
            "id": "a2",
            "title": "Backend Engineer",
            "location": "New York",
            "secondaryLocations": [{"location": "Stockholm", "address": {"addressCountry": "Sweden"}}],
            "descriptionPlain": "APIs.",
            "jobUrl": "https://jobs.ashbyhq.com/legora/a2",
            "publishedAt": "2026-12-02T10:00:00.000+00:00",
            "isListed": True,
        },
        {
            "id": "a3",
            "title": "Account Executive",
            "location": "Stockholm",
            "descriptionPlain": "Sell.",
            "jobUrl": "https://jobs.ashbyhq.com/legora/a3",
            "isListed": True,
        },
        {
            "id": "a4",
            "title": "Software Engineer",
            "location": "London",
            "descriptionPlain": "UK only.",
            "jobUrl": "https://jobs.ashbyhq.com/legora/a4",
            "isListed": True,
        },
        {
            "id": "a5",
            "title": "Software Engineer (unlisted)",
            "location": "Stockholm",
            "descriptionPlain": "Hidden.",
            "jobUrl": "https://jobs.ashbyhq.com/legora/a5",
            "isListed": False,
        },
    ]
}


class _Response:
    def __init__(self, status: int, payload: Any) -> None:
        self.status_code = status
        self._payload = payload

    def json(self) -> Any:
        return self._payload


def test_keeps_listed_swedish_engineering_roles_including_secondary_locations(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[str] = []

    def fake_get(url: str, **_: Any) -> _Response:
        calls.append(url)
        return _Response(200, PAYLOAD)

    monkeypatch.setattr(ashby.requests, "get", fake_get)
    result = ashby.fetch_ashby_jobs(_feed(), timeout_seconds=5, max_rows=10)

    assert calls == ["https://api.ashbyhq.com/posting-api/job-board/legora"]
    assert [row["id"] for row in result.rows] == ["ashby:legora_ashby:a1", "ashby:legora_ashby:a2"]
    first = result.rows[0]
    assert first["source_url"] == "https://jobs.ashbyhq.com/legora/a1"
    assert first["source_provider"] == "ashby"
    assert first["is_direct_company_source"] is True
    assert first["workplace_address"]["city"] == "Stockholm"
    assert result.provider_rows_before_filters == 5
    assert result.matching_rows_before_limit == 2


def test_respects_max_rows(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(ashby.requests, "get", lambda url, **_: _Response(200, PAYLOAD))
    result = ashby.fetch_ashby_jobs(_feed(), timeout_seconds=5, max_rows=1)
    assert len(result.rows) == 1
    assert result.matching_rows_before_limit == 2


def test_reports_http_errors_without_rows(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(ashby.requests, "get", lambda url, **_: _Response(404, {}))
    result = ashby.fetch_ashby_jobs(_feed(), timeout_seconds=5, max_rows=10)
    assert result.rows == []
    assert result.error == "http_404"


def test_matches_keywords_on_the_title_not_the_description(monkeypatch: pytest.MonkeyPatch) -> None:
    payload = {
        "jobs": [
            {
                "id": "p1",
                "title": "People Advisor",
                "location": "Stockholm",
                "descriptionPlain": "Partner with every software engineer and developer on the team.",
                "jobUrl": "https://jobs.ashbyhq.com/legora/p1",
                "isListed": True,
            }
        ]
    }
    monkeypatch.setattr(ashby.requests, "get", lambda url, **_: _Response(200, payload))
    result = ashby.fetch_ashby_jobs(_feed(), timeout_seconds=5, max_rows=10)
    assert result.rows == []
