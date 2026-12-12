"""Job facts the connector hands to the assistant: how to apply, the reference to quote, clean text, folder names."""

from __future__ import annotations

import html
import re
from typing import Any

JOBTECH_AD_URL = "https://jobsearch.api.jobtechdev.se/ad/"
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")

# Readable job IDs in ATS links. Ashby and Lever use UUIDs, which nobody quotes, so they have none.
_ATS_ID_PATTERNS = (
    re.compile(r"jobs\.ericsson\.com/(?:careers/)?(?:job-invite|careers)/(\d{5,})"),
    re.compile(r"myworkdayjobs\.com/.*_((?:JR|R|REQ)-?[\dA-Z-]*\d)(?:[/?#]|$)"),
    re.compile(r"greenhouse\.io/[^/]+/jobs/(\d+)"),
    re.compile(r"smartrecruiters\.com/[^/]+/(\d{6,})"),
    re.compile(r"/jobs/(\d{4,})-[a-z0-9]"),
    re.compile(r"[?&]rmjob=(\d+)"),
    re.compile(r"jobID:(\d+)"),
)


def _text(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    value = value.strip()
    return value or None


def _email(value: Any) -> str | None:
    text = _text(value)
    if not text:
        return None
    text = text.lower()
    return text if _EMAIL_RE.match(text) else None


def parse_jobtech_ad(ad: Any) -> dict[str, Any]:
    """The parts of a live JobTech ad that matter for applying. Never raises on odd shapes."""
    ad = ad if isinstance(ad, dict) else {}
    details = ad.get("application_details") if isinstance(ad.get("application_details"), dict) else {}
    contacts: list[dict[str, str | None]] = []
    raw_contacts = ad.get("application_contacts") if isinstance(ad.get("application_contacts"), list) else []
    for entry in raw_contacts:
        if not isinstance(entry, dict):
            continue
        name = _text(entry.get("name"))
        email = _email(entry.get("email"))
        if not name and not email:
            continue
        contacts.append(
            {
                "name": name or email,
                "title": _text(entry.get("description")) or _text(entry.get("contact_type")),
                "email": email,
                "phone": _text(entry.get("telephone")),
            }
        )
    deadline = _text(ad.get("application_deadline"))
    employer = ad.get("employer") if isinstance(ad.get("employer"), dict) else {}
    return {
        "email": _email(details.get("email")),
        "url": _text(details.get("url")),
        "reference": _text(details.get("reference")),
        "information": _text(details.get("information")),
        "other": _text(details.get("other")),
        "via_af": details.get("via_af") is True,
        "deadline": deadline[:10] if deadline else None,
        "contacts": contacts,
        "employer_website": _text(employer.get("url")),
    }


def apply_method(job: dict[str, Any], details: dict[str, Any] | None) -> dict[str, Any]:
    """How to apply: by email, on a URL, or by following the ad's own instructions."""
    details = details or {}
    note = details.get("information") or details.get("other")
    if details.get("email"):
        return {"kind": "email", "email": details["email"], "url": None, "note": note}
    if details.get("url"):
        return {"kind": "url", "url": details["url"], "email": None, "note": note}
    if job.get("source_name") == "jobtech":
        return {"kind": "ad", "url": job.get("source_url"), "email": None, "note": note}
    return {"kind": "url", "url": job.get("source_url"), "email": None, "note": note}


def job_reference(job: dict[str, Any], details: dict[str, Any] | None) -> str | None:
    """What to quote in a subject line: the employer's reference, the Platsbanken ad, or the ATS job ID."""
    if details and details.get("reference"):
        return f"Ref. {details['reference']}"
    url = str(job.get("source_url") or "")
    for pattern in _ATS_ID_PATTERNS:
        match = pattern.search(url)
        if match:
            return f"Job ID {match.group(1)}"
    if job.get("source_name") == "jobtech" and job.get("id"):
        return f"Platsbanken ad {job['id']}"
    return None


def clean_description(raw: str | None, *, max_chars: int = 12_000) -> str:
    text = raw or ""
    text = re.sub(r"(?i)<\s*li[^>]*>", "\n- ", text)
    text = re.sub(r"(?i)<\s*(br|/p|/div|/h\d|/ul|/ol|/li)[^>]*>", "\n", text)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text).replace("\xa0", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r" *\n *", "\n", text)
    text = re.sub(r"\n+(?=- )", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(text) > max_chars:
        text = text[:max_chars].rstrip() + "…"
    return text


_UNSAFE = re.compile(r'[<>:"/\\|?*\x00-\x1f]')


def folder_name(job: dict[str, Any]) -> str:
    """'<company> - <title> [<id>]', safe on Windows, at most 100 characters, stable for one job."""

    def tidy(value: Any, limit: int) -> str:
        text = _UNSAFE.sub(" ", str(value or "").strip())
        text = re.sub(r"\s+", " ", text).strip(" .")
        return text[:limit].rstrip(" .")

    suffix = f" [{job.get('id')}]"
    company = tidy(job.get("employer_name") or job.get("company_canonical") or "Company", 40)
    title = tidy(job.get("headline") or "Role", 100 - len(suffix) - len(company) - 3)
    return f"{company} - {title}{suffix}"
