"""Where the connector finds its settings: the repo's .env (secrets) and env vars set at registration."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Mapping

REPO_ROOT = Path(__file__).resolve().parents[1]
DOCUMENTS = "Personal"
DOWNLOADS = "{374DE290-123F-4565-9164-39C4925E467B}"
_SHELL_FOLDERS = r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders"


def windows_folder(value: str) -> Path | None:
    """Where Windows really keeps Documents or Downloads (either can be moved, e.g. to D:)."""
    try:
        import winreg
    except ImportError:
        return None
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, _SHELL_FOLDERS) as key:
            raw, _kind = winreg.QueryValueEx(key, value)
    except OSError:
        return None
    return Path(os.path.expandvars(str(raw))) if raw else None


def load_dotenv(path: Path, environ: dict[str, str] | None = None) -> None:
    """KEY=VALUE lines into the environment, never overriding what is already set."""
    target = os.environ if environ is None else environ
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip().removeprefix("export ").strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        target.setdefault(key, value)


@dataclass(frozen=True)
class Config:
    supabase_url: str
    service_key: str
    user_id: str | None
    cv_master: Path
    output_dir: Path
    downloads_dir: Path


def load_config(environ: Mapping[str, str] | None = None, folder: Callable[[str], Path | None] = windows_folder) -> Config:
    if environ is None:
        load_dotenv(REPO_ROOT / ".env")
        environ = os.environ
    home = Path.home()
    base = (folder(DOCUMENTS) or home / "Documents") / "SweJobs"
    return Config(
        supabase_url=str(environ.get("SUPABASE_URL", "")).rstrip("/"),
        service_key=str(environ.get("SUPABASE_SERVICE_ROLE_KEY", "")),
        user_id=environ.get("SWEJOBS_USER_ID") or None,
        cv_master=Path(environ.get("SWEJOBS_CV_TEX") or base / "CV master.tex"),
        output_dir=Path(environ.get("SWEJOBS_OUTPUT_DIR") or base / "Applications"),
        downloads_dir=Path(environ.get("SWEJOBS_DOWNLOADS") or folder(DOWNLOADS) or home / "Downloads"),
    )
