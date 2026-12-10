"""The owner's Gmail Apps Script (extension/apps-script/Code.gs): creates drafts, never sends."""

from __future__ import annotations

import html
import json
import re
from typing import Any
from urllib.parse import quote

import httpx


class GmailScriptError(RuntimeError):
    pass


class AppsScript:
    def __init__(self, url: str, secret: str, client: httpx.Client | None = None):
        self._url = url
        self._secret = secret
        self._client = client or httpx.Client(timeout=60, follow_redirects=True)

    def call(self, action: str, **payload: Any) -> dict[str, Any]:
        body = json.dumps({"action": action, "secret": self._secret, **payload})
        response = self._client.post(self._url, content=body.encode("utf-8"), headers={"Content-Type": "text/plain;charset=utf-8"})
        if response.status_code >= 400:
            raise GmailScriptError(f"Gmail script returned {response.status_code}")
        try:
            data = response.json()
        except ValueError as error:
            raise GmailScriptError("Gmail script didn't return JSON. Is the web app deployed with access for 'Anyone'?") from error
        if not data.get("ok"):
            if data.get("error") == "Bad secret":
                raise GmailScriptError("Bad secret: SWEJOBS_SECRET in the Apps Script doesn't match the one in SweJobs → Outreach → settings.")
            raise GmailScriptError(str(data.get("error") or "Gmail script refused the request"))
        return data

    def ping(self) -> dict[str, Any]:
        data = self.call("ping")
        return {"email": data.get("email"), "version": data.get("version")}

    def create_draft(self, *, key: str, to: str, subject: str, text: str, html_body: str, attachments: list[dict[str, str]]) -> dict[str, Any]:
        draft = {"key": key, "to": to, "subject": subject, "text": text, "html": html_body}
        if attachments:
            draft["attachments"] = attachments
        results = self.call("createDrafts", drafts=[draft]).get("results") or []
        result = results[0] if results else {}
        if result.get("error") or not result.get("draftId"):
            raise GmailScriptError(str(result.get("error") or "Gmail didn't create the draft"))
        return result


_URL_RE = re.compile(r"https?://[^\s<>()]+[^\s<>().,;:!?]")


def text_to_html(text: str) -> str:
    """Plain text to simple HTML: paragraphs on blank lines, <br> on single newlines, links clickable."""
    paragraphs = [block.strip("\n") for block in re.split(r"\n\s*\n", text.strip()) if block.strip()]
    rendered: list[str] = []
    for block in paragraphs:
        escaped = html.escape(block)
        escaped = _URL_RE.sub(lambda match: f'<a href="{match.group(0)}">{match.group(0)}</a>', escaped)
        rendered.append("<p>" + escaped.replace("\n", "<br>") + "</p>")
    return "\n".join(rendered)


def draft_url(message_id: str, account: str | None) -> str:
    """Gmail's compose window for the draft; ?authuser picks the right mailbox when several are signed in."""
    if account:
        return f"https://mail.google.com/mail/?authuser={quote(account)}#drafts?compose={quote(message_id)}"
    return f"https://mail.google.com/mail/u/0/#drafts?compose={quote(message_id)}"
