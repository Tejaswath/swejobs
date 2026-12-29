from __future__ import annotations

import hashlib
import json
import re
from urllib.parse import urlsplit
from datetime import UTC, datetime
from typing import Any

from dateutil import parser as date_parser

COUNTY_CODE_TO_NAME: dict[str, str] = {
    "01": "Stockholm",
    "03": "Uppsala",
    "12": "Skane",
    "13": "Halland",
    "14": "Vastra Gotaland",
    "17": "Varmland",
    "18": "Orebro",
    "19": "Vastmanland",
    "20": "Dalarna",
    "21": "Gavleborg",
    "22": "Vasternorrland",
    "23": "Jamtland",
    "24": "Vasterbotten",
    "25": "Norrbotten",
}

JS_SAFE_INTEGER_MAX = (1 << 53) - 1


def _get_path(obj: dict[str, Any], path: str) -> Any:
    current: Any = obj
    for part in path.split("."):
        if not isinstance(current, dict):
            return None
        current = current.get(part)
        if current is None:
            return None
    return current


def _first(obj: dict[str, Any], *paths: str) -> Any:
    for path in paths:
        value = _get_path(obj, path)
        if value not in (None, ""):
            return value
    return None


def http_url(value: Any) -> str | None:
    """The value as an absolute http(s) URL, or None. Feed links become hrefs in the app, so
    javascript:, data: and other schemes must never be stored."""
    text = _to_text(value)
    if not text:
        return None
    try:
        parts = urlsplit(text)
    except ValueError:
        return None
    if parts.scheme.lower() not in ("http", "https") or not parts.netloc:
        return None
    return text


def _to_text(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, str):
        return value.strip() or None
    if isinstance(value, (int, float, bool)):
        return str(value)
    if isinstance(value, dict):
        for key in ("text", "value", "label", "description"):
            if key in value and value[key]:
                return _to_text(value[key])
        return json.dumps(value, ensure_ascii=True)
    if isinstance(value, list):
        parts = [_to_text(v) for v in value]
        joined = " ".join([p for p in parts if p])
        return joined or None
    return str(value)


def _stable_int_id(raw_id: Any) -> int:
    if raw_id is None:
        raise ValueError("Job id is missing")
    if isinstance(raw_id, int) and abs(raw_id) <= JS_SAFE_INTEGER_MAX:
        return raw_id

    raw_str = str(raw_id).strip()
    if raw_str.isdigit():
        numeric_value = int(raw_str)
        if abs(numeric_value) <= JS_SAFE_INTEGER_MAX:
            return numeric_value

    digest = hashlib.md5(raw_str.encode("utf-8"), usedforsecurity=False).hexdigest()
    # 13 hex chars -> 52 bits, which is safely representable in JavaScript.
    return int(digest[:13], 16)


def _parse_datetime(value: Any) -> str | None:
    text = _to_text(value)
    if not text:
        return None
    text = text.replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(text)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=UTC)
        return dt.astimezone(UTC).isoformat()
    except ValueError:
        return None


def _parse_deadline_date(value: Any) -> str | None:
    text = _to_text(value)
    if not text:
        return None

    try:
        parsed = date_parser.parse(text)
    except (ValueError, TypeError, OverflowError):
        return None

    return parsed.date().isoformat()


def _detect_language(raw: dict[str, Any], headline: str, description: str) -> str:
    language = (_to_text(_first(raw, "language", "source.language")) or "").lower()
    if language in {"sv", "swe", "swedish"}:
        return "sv"
    if language in {"en", "eng", "english"}:
        return "en"

    text = f"{headline} {description}".lower()
    has_swedish = bool(re.search(r"[åäö]", text))
    has_english = any(token in text for token in ("the", "with", "experience", "engineer"))

    if has_swedish and has_english:
        return "mixed"
    if has_swedish:
        return "sv"
    return "en"


_ENGLISH_WORDS = frozenset(
    "the and with you your we our will are of to this that from have be who an as on at".split()
)
# Common short words of French, German, Dutch, Spanish, Italian and the Nordic languages that English never uses.
_FOREIGN_WORDS = frozenset(
    (
        "le la les des et vous nous pour avec une du est sur dans au aux notre votre "
        "und der die das mit für wir sie ist eine bei auf zu dich uns unser ein nicht auch "
        "het een van je wij jij voor zijn ons bij naar ook "
        "el los las y con para nosotros del una es "
        "il gli di che per siamo della "
        "og er vi til som av på har deg dig jeg ikke vår våre det et ett blir får "
        "och är att för inte vår våra"
    ).split()
)


def looks_english(headline: str, description: str) -> bool:
    """True when the ad text reads as English. Many ATS connectors hard-code lang="en", so lanes
    that promise English roles (abroad, Norway) check the words themselves. A title-only ad passes."""
    words = re.findall(r"[a-zà-ÿæøå]+", f"{headline} {description}".lower())
    english = sum(1 for word in words if word in _ENGLISH_WORDS)
    foreign = sum(1 for word in words if word in _FOREIGN_WORDS)
    if english + foreign < 4:
        return True
    return english >= 2 * foreign


def _detect_remote(raw: dict[str, Any], headline: str, description: str) -> bool:
    direct = _first(raw, "remote", "workplace.remote", "working_conditions.remote")
    if isinstance(direct, bool):
        return direct

    text = f"{headline} {description}".lower()
    return any(token in text for token in ("remote", "distans", "hybrid"))


def _skill(tag: str, pattern: str, source: str = "lower") -> tuple[str, re.Pattern[str], str]:
    return tag, re.compile(pattern), source


# Skills that a plain word match would miss or get wrong. "exact" ones are also everyday words ("go", "rust",
# "swift"), so they need the capital letter, and Go also needs a list around it ("Go, Python", "Java/Go").
_SKILL_PATTERNS = (
    _skill("c#", r"(?<!\w)c#|\bcsharp\b"),
    _skill(".net", r"(?<![\w.])\.net\b|\basp\.net\b|\bdotnet\b"),
    _skill("c++", r"(?<!\w)c\+\+"),
    _skill("go", r"\b[Gg]olang\b|(?<=[,/(] )Go(?=\s*[,/).;])|(?<=[,/(])Go(?=\s*[,/).;])|\bGo(?=\s*[,/]\s*[A-Z])", "exact"),
    _skill("rust", r"\bRust\b", "exact"),
    _skill("ruby", r"\bRuby\b", "exact"),
    _skill("swift", r"\bSwift(?:UI)?\b(?!\s+[a-z])", "exact"),
    _skill("scala", r"\bscala\b"),
    _skill("kotlin", r"\bkotlin\b"),
    _skill("php", r"\bphp\b"),
    _skill("node.js", r"\bnode\.?js\b"),
    _skill("next.js", r"\bnext\.?js\b"),
    _skill("angular", r"\bangular\b"),
    _skill("vue", r"\bvue(?:\.?js)?\b"),
    _skill("spring boot", r"\bspring ?boot\b"),
    _skill("fastapi", r"\bfastapi\b"),
    _skill("django", r"\bdjango\b"),
    _skill("postgresql", r"\bpostgres(?:ql)?\b"),
    _skill("mongodb", r"\bmongo ?db\b"),
    _skill("kafka", r"\bkafka\b"),
    _skill("airflow", r"\bairflow\b"),
    _skill("snowflake", r"\bsnowflake\b"),
    _skill("databricks", r"\bdatabricks\b"),
    _skill("pandas", r"\bpandas\b"),
    _skill("pytorch", r"\bpytorch\b"),
    _skill("tensorflow", r"\btensorflow\b"),
    _skill("scikit-learn", r"\bscikit-learn\b|\bsklearn\b"),
    _skill("langgraph", r"\blanggraph\b"),
    _skill("langchain", r"\blangchain\b"),
    _skill("rag", r"\bRAG\b|\b[Rr]etrieval[- ][Aa]ugmented\b", "exact"),
    _skill("llm", r"\bllms?\b|\blarge language models?\b"),
    _skill("mcp", r"\bMCP\b|\b[Mm]odel [Cc]ontext [Pp]rotocol\b", "exact"),
    _skill("linux", r"\blinux\b"),
)


def extract_tags(raw: dict[str, Any], headline: str, description: str) -> list[str]:
    tags: set[str] = set()
    candidates = _first(raw, "keywords", "skills", "competence", "must_have")
    if isinstance(candidates, list):
        for item in candidates:
            text = _to_text(item)
            if text:
                tags.add(text.lower().strip())

    original = f"{headline} {description}"
    combined = original.lower()
    for tag, pattern, source in _SKILL_PATTERNS:
        if pattern.search(combined if source == "lower" else original):
            tags.add(tag)
    for token in (
        "python",
        "java",
        "javascript",
        "typescript",
        "react",
        "kubernetes",
        "terraform",
        "docker",
        "sql",
        "aws",
        "azure",
        "gcp",
        "spark",
        "dbt",
    ):
        if re.search(rf"\b{re.escape(token)}\b", combined):
            tags.add(token)

    return sorted(tags)


def normalize_job(raw: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
    now = datetime.now(UTC).isoformat()

    job_id = _stable_int_id(_first(raw, "id", "uuid", "external_id", "ad_id"))
    headline = _to_text(_first(raw, "headline", "title", "occupation.label")) or "Untitled"
    description = _to_text(_first(raw, "description", "description.text", "summary")) or ""

    employer_name = _to_text(_first(raw, "employer.name", "employer_name", "company.name", "organization"))
    employer_id = _to_text(_first(raw, "employer.id", "employer.organization_number", "company.id"))

    municipality = _to_text(
        _first(
            raw,
            "workplace_address.municipality",
            "workplace_address.city",
            "workplace_address.municipality_name",
            "municipality",
            "location.municipality",
            "location.city",
        )
    )
    municipality_code = _to_text(
        _first(
            raw,
            "workplace_address.municipality_code",
            "workplace_address.municipality.code",
            "municipality_code",
            "location.municipality_code",
        )
    )
    region = _to_text(
        _first(
            raw,
            "workplace_address.region",
            "workplace_address.region_name",
            "workplace_address.county",
            "workplace_address.county_name",
            "region",
            "region_name",
            "location.region",
        )
    )
    region_code = _to_text(
        _first(
            raw,
            "workplace_address.region_code",
            "workplace_address.county_code",
            "region_code",
            "location.region_code",
        )
    )
    if not region_code and municipality_code and len(municipality_code) >= 2:
        region_code = municipality_code[:2]
    if not region and region_code:
        region = COUNTY_CODE_TO_NAME.get(region_code)

    occupation_id = _to_text(_first(raw, "occupation.concept_id", "occupation_id"))
    occupation_label = _to_text(_first(raw, "occupation.label", "occupation_label"))
    ssyk_code = _to_text(_first(raw, "occupation.ssyk", "ssyk_code"))

    employment_type = _to_text(_first(raw, "employment_type.label", "employment_type"))
    working_hours = _to_text(_first(raw, "working_hours_type.label", "working_hours"))

    source_name = _to_text(_first(raw, "source_name", "source.name")) or "jobtech"
    source_kind = _to_text(_first(raw, "source_kind")) or (
        "jobtech" if source_name == "jobtech" else "direct_company_ats"
    )
    if source_kind == "jobtech":
        source_url_paths = (
            "application_details.url",
            "apply_url",
            "webpage_url",
            "source_url",
            "absolute_url",
            "hosted_url",
            "url",
            "external_url",
        )
    else:
        # Preserve the established direct-ATS precedence exactly. Company-feed
        # adapters already provide their canonical application URL.
        source_url_paths = (
            "webpage_url",
            "source_url",
            "application_details.url",
            "absolute_url",
            "hosted_url",
            "url",
            "external_url",
            "apply_url",
        )
    source_url = next((url for url in (http_url(_get_path(raw, path)) for path in source_url_paths) if url), None)
    application_deadline = _parse_deadline_date(_first(raw, "application_deadline", "last_application_date"))

    published_at = _parse_datetime(_first(raw, "publication_date", "published_at", "created"))
    updated_at = _parse_datetime(_first(raw, "updated_at", "modified")) or now

    lang = _detect_language(raw, headline, description)
    remote_flag = _detect_remote(raw, headline, description)

    is_removed = bool(_first(raw, "removed", "is_removed", "deleted", "unpublished"))
    is_active = not is_removed
    removed_at = now if is_removed else None

    tags = extract_tags(raw, headline, description)

    source_provider = _to_text(_first(raw, "source_provider")) or (
        source_name if source_name not in {"", "jobtech"} else None
    )
    source_feed_key = _to_text(_first(raw, "source_feed_key"))
    source_company_key = _to_text(_first(raw, "source_company_key", "company_canonical"))
    direct_source_value = _first(raw, "is_direct_company_source")
    if isinstance(direct_source_value, bool):
        is_direct_company_source = direct_source_value
    else:
        is_direct_company_source = source_kind == "direct_company_ats"

    normalized = {
        "id": job_id,
        "source_name": source_name,
        "source_provider": source_provider,
        "source_kind": source_kind,
        "source_feed_key": source_feed_key,
        "source_company_key": source_company_key,
        "is_direct_company_source": is_direct_company_source,
        "headline": headline,
        "description": description,
        "employer_name": employer_name,
        "employer_id": employer_id,
        "municipality": municipality,
        "municipality_code": municipality_code,
        "region": region,
        "region_code": region_code,
        "occupation_id": occupation_id,
        "occupation_label": occupation_label,
        "ssyk_code": ssyk_code,
        "employment_type": employment_type,
        "working_hours": working_hours,
        "application_deadline": application_deadline,
        "application_deadline_date": application_deadline,
        "source_url": source_url,
        "lang": lang,
        "remote_flag": remote_flag,
        "is_active": is_active,
        "published_at": published_at,
        "updated_at": updated_at,
        "removed_at": removed_at,
        "ingested_at": now,
        "raw_json": raw,
    }

    return normalized, tags
