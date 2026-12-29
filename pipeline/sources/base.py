from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import subprocess
import re
from typing import Any
from urllib.parse import urlencode

import yaml


SUPPORTED_FEED_PROVIDERS = {
    "ashby",
    "greenhouse",
    "lever",
    "teamtailor",
    "smartrecruiters",
    "workday",
    "jobs2web",
    "html_fallback",
    "recruitee",
    "personio",
    "workable",
    "varbi",
}


@dataclass(frozen=True)
class CompanyFeed:
    feed_key: str
    provider: str
    slug_or_url: str
    company_canonical: str
    display_name: str | None
    enabled: bool
    priority: int
    location_filters: tuple[str, ...]
    keywords_any: tuple[str, ...]


@dataclass(frozen=True)
class FeedFetchResult:
    rows: list[dict[str, Any]]
    http_requests: int
    http_status: int | None
    endpoint_url: str | None = None
    location_filtering_supported: bool = True
    error: str | None = None
    provider_status: str | None = None
    provider_rows_before_filters: int | None = None
    matching_rows_before_limit: int | None = None
    # True when the fetch read the provider's whole listing (last page reached), even if it used
    # every request it was allowed: a complete listing can be reconciled.
    listing_complete: bool = False
    # True when pages were left unread: the rows are fine to save, but a missing job proves nothing.
    listing_truncated: bool = False
    # Source URLs of every job that matched the feed's filters, including those past the row cap,
    # so jobs beyond the cap are not mistaken for closed ones.
    matching_urls: frozenset[str] | None = None


def error_indicates_dns_failure(message: str | None) -> bool:
    text = str(message or "").lower()
    markers = (
        "failed to resolve",
        "could not resolve host",
        "name resolutionerror",
        "temporary failure in name resolution",
        "nodename nor servname provided",
        "name or service not known",
        "getaddrinfo failed",
    )
    return any(marker in text for marker in markers)


def curl_fetch_text(
    url: str,
    *,
    params: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
    timeout_seconds: int = 30,
) -> tuple[str, int, str]:
    query = urlencode(
        [(key, str(value)) for key, value in (params or {}).items() if value not in (None, "")]
    )
    target = f"{url}?{query}" if query else url
    marker_status = "__SWEJOBS_HTTP_STATUS__:"
    marker_url = "__SWEJOBS_EFFECTIVE_URL__:"
    cmd = [
        "curl",
        "-sS",
        "-L",
        "--max-time",
        str(max(1, int(timeout_seconds))),
        "--connect-timeout",
        str(max(1, min(10, int(timeout_seconds)))),
    ]
    for key, value in (headers or {}).items():
        cmd.extend(["-H", f"{key}: {value}"])
    cmd.extend(
        [
            "-w",
            f"\n{marker_status}%{{http_code}}\n{marker_url}%{{url_effective}}",
            target,
        ]
    )
    result = subprocess.run(
        cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", check=False
    )
    if result.returncode != 0:
        error = (result.stderr or result.stdout or "").strip() or f"curl_exit_{result.returncode}"
        raise RuntimeError(error)

    output = result.stdout or ""
    status_idx = output.rfind(marker_status)
    url_idx = output.rfind(marker_url)
    if status_idx < 0 or url_idx < 0 or url_idx < status_idx:
        raise RuntimeError("curl_missing_status_markers")

    body = output[:status_idx].rstrip("\n")
    status_text = output[status_idx + len(marker_status) : output.find("\n", status_idx)].strip()
    effective_url = output[url_idx + len(marker_url) :].strip()
    try:
        status = int(status_text)
    except ValueError as exc:
        raise RuntimeError(f"curl_invalid_status:{status_text}") from exc
    return body, status, effective_url or target


def _normalize_text(value: str) -> str:
    normalized = re.sub(r"[^a-z0-9åäö]+", " ", str(value).lower())
    return re.sub(r"\s+", " ", normalized).strip()


def _as_tuple_strings(value: Any) -> tuple[str, ...]:
    if value is None:
        return ()
    if isinstance(value, str):
        normalized = value.strip()
        return (normalized,) if normalized else ()
    if not isinstance(value, list):
        return ()
    result: list[str] = []
    for item in value:
        text = str(item).strip()
        if text:
            result.append(text)
    return tuple(result)


def load_company_feeds(config_path: str) -> list[CompanyFeed]:
    path = Path(config_path)
    if not path.exists():
        return []
    payload = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict):
        return []

    entries = payload.get("feeds")
    if not isinstance(entries, list):
        return []

    feeds: list[CompanyFeed] = []
    for row in entries:
        if not isinstance(row, dict):
            continue
        provider = str(row.get("provider") or "").strip().lower()
        if provider not in SUPPORTED_FEED_PROVIDERS:
            continue

        feed_key = str(row.get("feed_key") or "").strip().lower()
        slug_or_url = str(row.get("slug_or_url") or "").strip()
        company_canonical = str(row.get("company_canonical") or "").strip()
        if not feed_key or not slug_or_url or not company_canonical:
            continue

        feeds.append(
            CompanyFeed(
                feed_key=feed_key,
                provider=provider,
                slug_or_url=slug_or_url,
                company_canonical=company_canonical,
                display_name=str(row.get("display_name") or "").strip() or None,
                enabled=bool(row.get("enabled", True)),
                priority=int(row.get("priority", 100)),
                location_filters=_as_tuple_strings(row.get("location_filters")),
                keywords_any=_as_tuple_strings(row.get("keywords_any")),
            )
        )

    feeds.sort(key=lambda item: (item.priority, item.feed_key))
    return feeds


def matches_any_keyword(text: str, keywords_any: tuple[str, ...]) -> bool:
    if not keywords_any:
        return True
    normalized_text = _normalize_text(text)
    if not normalized_text:
        return False
    haystack = f" {normalized_text} "
    for keyword in keywords_any:
        normalized_keyword = _normalize_text(keyword)
        if not normalized_keyword:
            continue
        if f" {normalized_keyword} " in haystack:
            return True
        # Swedish joins words: "Embeddedutvecklare", "Javautvecklare". Long keywords may sit inside a word;
        # short ones ("it", "data", "test") stay whole-word so "Kvalitetsansvarig" doesn't match "it".
        if len(normalized_keyword) >= 6 and " " not in normalized_keyword and normalized_keyword in normalized_text:
            return True
    return False


# Counties and towns, so a feed whose list says "Sweden" keeps jobs anywhere in Sweden even when the
# ATS only names the town (AFRY in Jönköping, Trollhättan, Karlskrona and Åmål used to be dropped).
_SWEDISH_PLACES_RAW = (
    # counties (län); SmartRecruiters writes "<name> County"
    "stockholm", "uppsala", "södermanland", "östergötland", "jönköping", "kronoberg", "kalmar", "gotland",
    "blekinge", "skåne", "halland", "västra götaland", "värmland", "örebro", "västmanland", "dalarna",
    "gävleborg", "västernorrland", "jämtland", "västerbotten", "norrbotten",
    # towns
    "göteborg", "gothenburg", "malmö", "lund", "linköping", "norrköping", "västerås", "helsingborg",
    "umeå", "gävle", "borås", "södertälje", "eskilstuna", "halmstad", "växjö", "karlstad", "sundsvall",
    "östersund", "trollhättan", "luleå", "borlänge", "falun", "skövde", "kristianstad", "karlskrona",
    "uddevalla", "varberg", "örnsköldsvik", "nyköping", "motala", "landskrona", "visby", "kiruna",
    "skellefteå", "piteå", "solna", "sundbyberg", "kista", "täby", "nacka", "huddinge", "lidingö",
    "danderyd", "sollentuna", "järfälla", "botkyrka", "haninge", "upplands väsby", "märsta", "arlanda",
    "lidköping", "alingsås", "kungsbacka", "mölndal", "kungälv", "stenungsund", "falkenberg", "ängelholm",
    "trelleborg", "ystad", "hässleholm", "kalix", "kramfors", "härnösand", "sandviken", "hudiksvall",
    "söderhamn", "mora", "ludvika", "avesta", "köping", "enköping", "sala", "katrineholm", "strängnäs",
    "oskarshamn", "västervik", "ljungby", "värnamo", "nässjö", "vetlanda", "mariestad", "åmål", "laxå",
    "karlskoga", "arvika", "kumla", "vänersborg", "olofström", "ronneby", "karlshamn", "simrishamn",
    "staffanstorp", "lomma", "eslöv", "höganäs", "vellinge", "burlöv", "lerum", "partille", "härryda",
    "sverige", "sweden",
)


def _fold(value: str) -> str:
    return value.replace("å", "a").replace("ä", "a").replace("ö", "o")


_SWEDISH_PLACES = tuple(sorted({form for raw in _SWEDISH_PLACES_RAW for form in (raw, _fold(raw))}))
_SWEDEN_FILTERS = {"sweden", "sverige", "se"}


def is_swedish_location(text: str) -> bool:
    haystack = f" {_normalize_text(text)} "
    return any(f" {place} " in haystack for place in _SWEDISH_PLACES)


# Danish, Norwegian and Finnish places, written the way _fold_nordic leaves them
# (ø -> o, æ -> ae; å/ä/ö kept and also folded).
_NORDIC_PLACES_RAW: dict[str, tuple[str, ...]] = {
    "DK": (
        "denmark", "danmark", "copenhagen", "kobenhavn", "aarhus", "arhus", "odense", "aalborg", "esbjerg",
        "kolding", "vejle", "horsens", "roskilde", "herning", "lyngby", "kongens lyngby", "ballerup", "vedbaek",
        "hellerup", "glostrup", "taastrup", "hillerod", "frederiksberg", "billund", "sonderborg", "bagsvaerd",
        "kastrup", "soborg", "herlev", "hvidovre", "fredericia",
    ),
    "NO": (
        "norway", "norge", "oslo", "bergen", "trondheim", "stavanger", "drammen", "fredrikstad", "kristiansand",
        "tromso", "sandnes", "asker", "baerum", "lysaker", "fornebu", "sandvika", "moss", "horten", "kongsberg",
        "lillestrom", "skien", "porsgrunn", "alesund", "bodo", "hamar", "gjovik", "sarpsborg", "arendal",
        "haugesund", "molde", "raufoss", "billingstad",
    ),
    "FI": (
        "finland", "suomi", "helsinki", "helsingfors", "espoo", "esbo", "vantaa", "tampere", "tammerfors", "oulu",
        "turku", "abo", "jyvaskyla", "lahti", "kuopio", "pori", "joensuu", "lappeenranta", "vaasa", "seinajoki",
        "rovaniemi", "kotka", "salo", "hameenlinna", "kerava", "kirkkonummi", "otaniemi", "keilaniemi",
    ),
}
_COUNTRY_FILTERS: dict[str, str] = {
    "sweden": "SE", "sverige": "SE", "se": "SE",
    "denmark": "DK", "danmark": "DK", "dk": "DK",
    "norway": "NO", "norge": "NO",
    "finland": "FI", "suomi": "FI", "fi": "FI",
}
_COUNTRY_PRIORITY = ("SE", "DK", "NO", "FI")


def _fold_nordic(value: str) -> str:
    lowered = str(value).lower().replace("ø", "o").replace("æ", "ae").replace("ü", "u")
    return _normalize_text(lowered)


_NORDIC_PLACES: dict[str, tuple[str, ...]] = {
    code: tuple(sorted({form for raw in places for form in (raw, _fold(raw))}))
    for code, places in _NORDIC_PLACES_RAW.items()
}


def _countries_in(text: str) -> set[str]:
    folded = _fold_nordic(text)
    if not folded:
        return set()
    haystack = f" {folded} "
    found = {code for code, places in _NORDIC_PLACES.items() if any(f" {place} " in haystack for place in places)}
    if is_swedish_location(folded):
        found.add("SE")
    return found


def country_of_location(text: str) -> str | None:
    """SE, DK, NO or FI for a Nordic location (highest priority wins when several are listed), XX for
    anywhere else, None when there is no location text at all."""
    if not _normalize_text(text):
        return None
    found = _countries_in(text)
    # Teamtailor and others end a location with an ISO code: "Boden, Boden, SE".
    trailing = re.search(r",\s*(SE|DK|NO|FI)\s*$", text.strip())
    if trailing:
        found.add(trailing.group(1))
    for code in _COUNTRY_PRIORITY:
        if code in found:
            return code
    return "XX"


def matches_location(text: str, location_filters: tuple[str, ...]) -> bool:
    if not location_filters:
        return True
    normalized_text = _normalize_text(text)
    if not normalized_text:
        return False
    haystack = f" {normalized_text} "
    for value in location_filters:
        normalized = _normalize_text(value)
        if normalized and f" {normalized} " in haystack:
            return True
    wanted = {_COUNTRY_FILTERS[_normalize_text(value)] for value in location_filters if _normalize_text(value) in _COUNTRY_FILTERS}
    if wanted:
        return bool(wanted & _countries_in(text))
    return False


def country_code_for_job(job: dict[str, Any], feed_filters: tuple[str, ...] | None = None) -> str | None:
    """Country of a normalized job row.

    JobTech jobs are always Swedish. Company jobs use their location. A feed that only keeps Swedish
    places can only hold Swedish jobs, so a town missing from our lists ("Tranås", "Bromma") is SE.
    """
    if str(job.get("source_kind") or "").strip().lower() == "jobtech":
        return "SE"
    code = country_of_location(" ".join(str(job.get(key) or "") for key in ("municipality", "region")))
    if code is None and str(job.get("source_name") or "").strip().lower() == "arbeitnow":
        # Arbeitnow is a European board: an ad with no location is abroad unless its title names a Nordic place.
        # Without a code the app would assume Sweden and the abroad checks would never run.
        code = country_of_location(str(job.get("headline") or "")) or "XX"
    if code is None and feed_filters and all(country_of_location(place) == "SE" for place in feed_filters):
        return "SE"  # a board without locations (Swedish universities) whose feed only holds Swedish jobs
    if code == "XX" and feed_filters:
        # Filters that are towns we don't know ("Boden") are fine; any other Nordic country is not.
        filter_codes = {country_of_location(place) for place in feed_filters}
        if "SE" in filter_codes and filter_codes <= {"SE", "XX"}:
            return "SE"
    return code
