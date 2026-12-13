"""Turning a tailored .tex into a PDF: locally with pdflatex when it's installed, otherwise in Overleaf.

Overleaf's public "open in Overleaf" endpoint takes a POST to https://www.overleaf.com/docs with the
LaTeX in `encoded_snip`. The connector writes a small local HTML page that submits that form, and
opens it in the default browser, so the owner lands in a new Overleaf project with their CV compiled.
"""

from __future__ import annotations

import html
import re
import shutil
import os
import subprocess
import time
from pathlib import Path
from urllib.parse import quote

OVERLEAF_DOCS_URL = "https://www.overleaf.com/docs"
_MIKTEX_PATHS = (
    Path.home() / "AppData/Local/Programs/MiKTeX/miktex/bin/x64/pdflatex.exe",
    Path("C:/Program Files/MiKTeX/miktex/bin/x64/pdflatex.exe"),
)


def find_pdflatex() -> str | None:
    found = shutil.which("pdflatex")
    if found:
        return found
    for candidate in _MIKTEX_PATHS:
        if candidate.exists():
            return str(candidate)
    return None


def compile_pdf(tex_path: Path, pdflatex: str, timeout: int = 120) -> Path:
    """Runs pdflatex next to the .tex; returns the PDF path or raises RuntimeError with the log tail."""
    # No shell escape, and (on TeX Live) reads and writes limited to the working folder, so a
    # tailored CV cannot pull local files such as .env into the PDF.
    env = {**os.environ, "openin_any": "p", "openout_any": "p"}
    result = subprocess.run(
        [
            pdflatex,
            "-no-shell-escape",
            "-interaction=nonstopmode",
            "-halt-on-error",
            f"-output-directory={tex_path.parent}",
            str(tex_path),
        ],
        capture_output=True,
        text=True,
        timeout=timeout,
        cwd=str(tex_path.parent),
        env=env,
    )
    pdf = tex_path.with_suffix(".pdf")
    if result.returncode != 0 or not pdf.exists():
        raise RuntimeError("pdflatex failed: " + (result.stdout or result.stderr)[-800:])
    return pdf


def overleaf_form_html(tex: str, file_name: str) -> str:
    encoded = quote(tex, safe="")
    title = html.escape(file_name)
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Opening {title} in Overleaf…</title>
<style>body{{font:15px/1.5 system-ui,sans-serif;margin:15vh auto;max-width:34rem;color:#1a1a1a;background:#faf8f4}}button{{font:inherit;padding:.5rem 1rem}}</style>
</head><body onload="document.getElementById('overleaf').submit()">
<p>Opening <strong>{title}</strong> in Overleaf. If nothing happens, press the button.</p>
<form id="overleaf" action="{OVERLEAF_DOCS_URL}" method="post">
<input type="hidden" name="encoded_snip" value="{encoded}">
<input type="hidden" name="snip_name" value="{title}">
<input type="hidden" name="engine" value="pdflatex">
<button type="submit">Open in Overleaf</button>
</form>
<p>In Overleaf, check that it is still one full page, then use Download PDF (the arrow next to Recompile).</p>
</body></html>
"""


def _letters(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", text.lower())


def newest_pdf(folder: Path, since: float, prefer: str | None = None) -> Path | None:
    """The newest PDF in folder changed after `since` (epoch seconds). A file named like `prefer`
    (Overleaf names downloads after the project, sometimes with " (1)") wins over other new PDFs."""
    if not folder.exists():
        return None
    candidates = [path for path in folder.glob("*.pdf") if path.is_file() and path.stat().st_mtime >= since]
    if prefer and _letters(prefer):
        named = [path for path in candidates if _letters(path.stem).startswith(_letters(prefer))]
        candidates = named or candidates
    return max(candidates, key=lambda path: path.stat().st_mtime) if candidates else None


def minutes_ago(minutes: int) -> float:
    return time.time() - minutes * 60
