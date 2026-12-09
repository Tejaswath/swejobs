"""Refresh src/data/visaRegisters.json from the official sponsor lists (rerun monthly; see RUNBOOK).

    .venv/Scripts/python scripts/refresh_visa_registers.py

Downloads the Danish, Finnish, Dutch and UK lists, matches them against our company feeds and
target companies, and writes only the matches. Check new matches by hand before shipping them.
"""
from __future__ import annotations

import json
import re
import sys
from datetime import date
from pathlib import Path

import requests
import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from pipeline import visa_registers as vr  # noqa: E402

UA = {"User-Agent": "Mozilla/5.0 (compatible; SweJobs register refresh)"}
# Matches checked by hand and rejected: the register entry is a different company with the same name.
HAND_REJECTED = {("GB", "veo"), ("GB", "relex")}


def our_companies() -> dict[str, list[str]]:
    companies: dict[str, set[str]] = {}
    feeds = yaml.safe_load((ROOT / "pipeline/config/company_feeds.yaml").read_text(encoding="utf-8"))["feeds"]
    for feed in feeds:
        key = str(feed["company_canonical"])
        companies.setdefault(key, set()).update({key, str(feed.get("display_name") or key)})
    source = (ROOT / "src/lib/targetCompanies.ts").read_text(encoding="utf-8")
    for key, name, canonicals in re.findall(r'key: "([^"]+)", name: "([^"]+)", canonicals: (\[[^\]]*\])', source):
        values = companies.setdefault(key, set())
        values.update({name, *json.loads(canonicals)})
    return {key: sorted(values) for key, values in companies.items()}


def fetch(url: str) -> str:
    response = requests.get(url, headers=UA, timeout=60)
    response.raise_for_status()
    response.encoding = response.encoding or "utf-8"
    return response.text


def main() -> int:
    companies = our_companies()
    today = date.today().isoformat()
    out: dict = {"fetched_at": today, "sources": {}, "matches": []}
    parsers = {"DK": vr.parse_dk, "FI": vr.parse_fi, "NL": vr.parse_nl}
    for country, url in vr.SOURCES.items():
        try:
            page = fetch(url)
            if country == "GB":
                csv_url = vr.uk_csv_url(page)
                if not csv_url:
                    raise RuntimeError("CSV link not found on the publication page")
                names = vr.parse_uk(fetch(csv_url))
            else:
                names = parsers[country](page)
        except Exception as exc:  # noqa: BLE001
            print(f"{country}: FAILED {exc}", file=sys.stderr)
            continue
        found = {key: entry for key, entry in vr.match_register(names, companies).items() if (country, key) not in HAND_REJECTED}
        out["sources"][country] = {"url": url, "entries": len(names), "matched": len(found)}
        for key, entry in sorted(found.items()):
            out["matches"].append({"company": key, "country": country, "register_name": entry})
        print(f"{country}: {len(names)} entries, {len(found)} of ours")
    target = ROOT / "src/data/visaRegisters.json"
    target.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {target.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
