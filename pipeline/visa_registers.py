"""Official lists of employers that do their part of a work permit, matched against our companies.

- Denmark: SIRI fast-track certified companies (HTML table).
- Finland: Migri certified employers (HTML table, updated weekly).
- Netherlands: IND recognised sponsors for regular labour and highly skilled migrants (HTML table).
- United Kingdom: Home Office register of licensed worker sponsors (CSV, linked from the publication page).

Only matches for companies we track or target are written out (src/data/visaRegisters.json),
never the full lists. A register counts only for jobs in its own country.
"""

from __future__ import annotations

import csv
import html
import io
import re
from typing import Iterable

SOURCES = {
    "DK": "https://nyidanmark.dk/en-GB/Words-and-concepts/SIRI/Certified-companies",
    "FI": "https://migri.fi/en/employers/certified-employers",
    "NL": "https://ind.nl/en/public-register-recognised-sponsors/public-register-regular-labour-and-highly-skilled-migrants",
    "GB": "https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers",
}

_LEGAL_FORMS = re.compile(
    r"\b(?:a/s|aps|ivs|oyj|oy|ab|publ|asa|as|ltd|limited|plc|llp|inc|gmbh|b\.?v\.?|n\.?v\.?|s\.?a\.?s?|sarl|ag|se)\b\.?",
    re.IGNORECASE,
)
# A register entry may add one of these after the company name ("Wärtsilä Finland Oy").
_ALLOWED_SUFFIXES = {"finland", "suomi", "denmark", "danmark", "sweden", "sverige", "norway", "norge", "nordic", "nordics",
                     "uk", "netherlands", "nederland", "europe", "international", "group", "holding"}


def normalize_legal_name(name: str) -> str:
    text = html.unescape(name).lower()
    text = _LEGAL_FORMS.sub(" ", text)
    text = re.sub(r"[^\w\s&]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _cell_text(fragment: str) -> str:
    text = re.sub(r"<[^>]+>", " ", fragment)
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def _first_cells(page: str, tag: str) -> list[str]:
    names: list[str] = []
    for row in re.findall(r"<tr\b.*?</tr>", page, flags=re.S | re.I):
        cell = re.search(rf"<{tag}\b[^>]*>(.*?)</{tag}>", row, flags=re.S | re.I)
        if cell:
            text = _cell_text(cell.group(1))
            if text:
                names.append(text)
    return names


def parse_dk(page: str) -> list[str]:
    return _first_cells(page, "td")


def parse_fi(page: str) -> list[str]:
    body = page.split("<tbody", 1)[-1]
    return _first_cells(body, "td")


def parse_nl(page: str) -> list[str]:
    return _first_cells(page, "th")


def parse_uk(text: str) -> list[str]:
    reader = csv.DictReader(io.StringIO(text))
    return [row["Organisation Name"].strip() for row in reader if (row.get("Organisation Name") or "").strip()]


def uk_csv_url(publication_page: str) -> str | None:
    match = re.search(r'href="(https://assets\.publishing\.service\.gov\.uk/[^"]+\.csv)"', publication_page)
    return match.group(1) if match else None


def match_register(register_names: Iterable[str], companies: dict[str, list[str]]) -> dict[str, str]:
    """{company key: register entry} for whole-name matches, allowing one country or group word after the name."""
    wanted: dict[str, str] = {}
    for key, canonicals in companies.items():
        for canonical in canonicals:
            normalized = normalize_legal_name(canonical)
            if normalized:
                wanted[normalized] = key
    found: dict[str, str] = {}
    for entry in register_names:
        normalized = normalize_legal_name(entry)
        words = normalized.split(" ")
        candidates = [normalized]
        if len(words) > 1 and words[-1] in _ALLOWED_SUFFIXES:
            candidates.append(" ".join(words[:-1]))
        for candidate in candidates:
            key = wanted.get(candidate)
            if key and key not in found:
                found[key] = entry
    return found
