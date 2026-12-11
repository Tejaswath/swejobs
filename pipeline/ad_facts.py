"""Facts read from an ad's own text, which can disagree with the feed's structured fields.

normalize_ad_text: HTML ads arrive with tags, entities and non-breaking spaces ("without&nbsp;visa&nbsp;sponsorship"),
which plain-space patterns never match. ad_deadline: the closing date the ad itself states ("Application deadline:
January 3rd"), which can be months earlier than the date the job board lists.
"""
from __future__ import annotations

import html
import re
from datetime import date, datetime, timedelta

_SPACES = re.compile(r"[\s  -​  　]+")


def normalize_ad_text(text: str) -> str:
    """Plain text with single spaces: tags dropped, entities decoded (twice, for double-escaped feeds)."""
    plain = re.sub(r"<[^>]+>", " ", text or "")
    plain = html.unescape(html.unescape(plain))
    plain = re.sub(r"<[^>]+>", " ", plain)
    return _SPACES.sub(" ", plain).strip()


_MONTHS = {
    "jan": 1, "january": 1, "januari": 1,
    "feb": 2, "february": 2, "februari": 2,
    "mar": 3, "march": 3, "mars": 3,
    "apr": 4, "april": 4,
    "may": 5, "maj": 5,
    "jun": 6, "june": 6, "juni": 6,
    "jul": 7, "july": 7, "juli": 7,
    "aug": 8, "august": 8, "augusti": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10, "okt": 10, "oktober": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}
_MONTH = "(" + "|".join(sorted(_MONTHS, key=len, reverse=True)) + r")\.?"
_DAY = r"(\d{1,2})(?:st|nd|rd|th|:e|:a)?"
_YEAR = r"(?:,?\s+(20\d{2}))?"

# What introduces a deadline, in English and Swedish.
_LEAD = (
    r"(?:application deadline|deadline for applications?|closing date|applications? close[sd]?(?: on)?"
    r"|last day to apply|apply (?:no later than|by|before)|sista ansökningsdag(?:en)?|ansök senast)"
    r"(?:\s*(?:is|är|:|-|–|den|on))*\s*"
)
_ISO = re.compile(_LEAD + r"(20\d{2})-(\d{2})-(\d{2})", re.I)
_DAY_MONTH = re.compile(_LEAD + _DAY + r"(?:\s+of)?\s+" + _MONTH + _YEAR + r"\b", re.I)
_MONTH_DAY = re.compile(_LEAD + _MONTH + r"\s+" + _DAY + _YEAR + r"\b", re.I)


def _safe_date(year: int, month: int, day: int) -> date | None:
    try:
        return date(year, month, day)
    except ValueError:
        return None


def _with_year(month: int, day: int, year: str | None, published: date) -> date | None:
    if year:
        return _safe_date(int(year), month, day)
    # No year written: the next time that day comes round after the ad went up.
    candidate = _safe_date(published.year, month, day)
    if candidate and candidate < published - timedelta(days=7):
        candidate = _safe_date(published.year + 1, month, day)
    return candidate


def ad_deadline(text: str, published: date | datetime | None = None) -> date | None:
    """The closing date the ad states, or None. Dates before the ad went up or over a year out are ignored."""
    plain = normalize_ad_text(text)
    base = published.date() if isinstance(published, datetime) else (published or date.today())
    found: date | None = None
    match = _ISO.search(plain)
    if match:
        found = _safe_date(int(match.group(1)), int(match.group(2)), int(match.group(3)))
    if found is None:
        match = _DAY_MONTH.search(plain)
        if match:
            found = _with_year(_MONTHS[match.group(2).lower()], int(match.group(1)), match.group(3), base)
    if found is None:
        match = _MONTH_DAY.search(plain)
        if match:
            found = _with_year(_MONTHS[match.group(1).lower()], int(match.group(2)), match.group(3), base)
    if found is None or found < base - timedelta(days=7) or found > base + timedelta(days=400):
        return None
    return found
