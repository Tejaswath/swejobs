import json
import os
import re
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock
from urllib.parse import unquote

try:
    import httpx
except ImportError:  # pragma: no cover - httpx arrives with supabase in CI
    raise unittest.SkipTest("httpx is not installed")

from connector import overleaf
from connector.config import DOCUMENTS, DOWNLOADS, load_config, load_dotenv, windows_folder
from connector.gmail import AppsScript, GmailScriptError, draft_url, text_to_html


def script(handler) -> AppsScript:
    return AppsScript("https://script.google.com/macros/s/x/exec", "s3cret", client=httpx.Client(transport=httpx.MockTransport(handler)))


class AppsScriptTests(unittest.TestCase):
    def test_ping_posts_action_and_secret_as_plain_text(self):
        seen = {}

        def handler(request):
            seen["type"] = request.headers["content-type"]
            seen["body"] = json.loads(request.content)
            return httpx.Response(200, json={"ok": True, "email": "alex@gmail.com", "version": "2026-12-11"})

        self.assertEqual(script(handler).ping(), {"email": "alex@gmail.com", "version": "2026-12-11"})
        self.assertTrue(seen["type"].startswith("text/plain"))
        self.assertEqual(seen["body"], {"action": "ping", "secret": "s3cret"})

    def test_bad_secret_says_which_setting_to_fix(self):
        with self.assertRaises(GmailScriptError) as caught:
            script(lambda request: httpx.Response(200, json={"ok": False, "error": "Bad secret"})).ping()
        self.assertIn("SWEJOBS_SECRET", str(caught.exception))

    def test_sign_in_page_instead_of_json(self):
        with self.assertRaises(GmailScriptError) as caught:
            script(lambda request: httpx.Response(200, text="<html>Sign in</html>")).ping()
        self.assertIn("didn't return JSON", str(caught.exception))

    def test_http_error(self):
        with self.assertRaises(GmailScriptError) as caught:
            script(lambda request: httpx.Response(500)).ping()
        self.assertIn("500", str(caught.exception))

    def test_draft_result_and_attachments(self):
        sent = []

        def handler(request):
            sent.append(json.loads(request.content))
            return httpx.Response(200, json={"ok": True, "results": [{"key": "job-1", "draftId": "d1", "messageId": "m1", "attached": 1}]})

        result = script(handler).create_draft(key="job-1", to="a@b.se", subject="S", text="T", html_body="<p>T</p>", attachments=[{"name": "cv.pdf", "mimeType": "application/pdf", "base64": "JVBE"}])
        self.assertEqual(result["draftId"], "d1")
        self.assertEqual(sent[0]["action"], "createDrafts")
        self.assertEqual(sent[0]["drafts"][0]["attachments"][0]["name"], "cv.pdf")

    def test_no_attachments_key_when_there_are_none(self):
        sent = []

        def handler(request):
            sent.append(json.loads(request.content))
            return httpx.Response(200, json={"ok": True, "results": [{"key": "job-1", "draftId": "d1", "messageId": "m1"}]})

        script(handler).create_draft(key="job-1", to="a@b.se", subject="S", text="T", html_body="<p>T</p>", attachments=[])
        self.assertNotIn("attachments", sent[0]["drafts"][0])

    def test_per_draft_error_is_raised(self):
        handler = lambda request: httpx.Response(200, json={"ok": True, "results": [{"key": "job-1", "error": "Daily cap reached"}]})  # noqa: E731
        with self.assertRaises(GmailScriptError) as caught:
            script(handler).create_draft(key="job-1", to="a@b.se", subject="S", text="T", html_body="", attachments=[])
        self.assertIn("Daily cap reached", str(caught.exception))


class EmailHtmlTests(unittest.TestCase):
    def test_paragraphs_breaks_links_and_escaping(self):
        html = text_to_html("Hi <b>Anna</b>,\n\nSee https://example.com/x.\nThanks")
        self.assertEqual(html, '<p>Hi &lt;b&gt;Anna&lt;/b&gt;,</p>\n<p>See <a href="https://example.com/x">https://example.com/x</a>.<br>Thanks</p>')

    def test_draft_url_picks_the_account(self):
        self.assertEqual(draft_url("m1", "alex@gmail.com"), "https://mail.google.com/mail/?authuser=alex%40gmail.com#drafts?compose=m1")
        self.assertEqual(draft_url("m1", None), "https://mail.google.com/mail/u/0/#drafts?compose=m1")


class OverleafTests(unittest.TestCase):
    def test_form_carries_the_exact_tex(self):
        tex = '\\documentclass{article}\n% 50% "quoted" <tag> & Malmö\n\\begin{document}x\\end{document}\n'
        page = overleaf.overleaf_form_html(tex, "CV <Alex>.tex")
        value = re.search(r'name="encoded_snip" value="([^"]*)"', page).group(1)
        self.assertEqual(unquote(value), tex)
        self.assertNotIn("<tag>", page)
        self.assertIn('action="https://www.overleaf.com/docs" method="post"', page)
        self.assertIn('name="engine" value="pdflatex"', page)
        self.assertIn("CV &lt;Alex&gt;.tex", page)

    def test_newest_pdf_after_a_moment(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            old = folder / "old.pdf"
            old.write_bytes(b"%PDF")
            past = time.time() - 7200
            os.utime(old, (past, past))
            (folder / "notes.txt").write_text("x")
            self.assertIsNone(overleaf.newest_pdf(folder, overleaf.minutes_ago(30)))
            fresh = folder / "fresh.pdf"
            fresh.write_bytes(b"%PDF")
            self.assertEqual(overleaf.newest_pdf(folder, overleaf.minutes_ago(30)), fresh)
            self.assertIsNone(overleaf.newest_pdf(folder / "missing", 0))

    def test_find_pdflatex(self):
        with mock.patch.object(overleaf.shutil, "which", return_value=None), mock.patch.object(overleaf, "_MIKTEX_PATHS", (Path("Z:/none/pdflatex.exe"),)):
            self.assertIsNone(overleaf.find_pdflatex())
        with mock.patch.object(overleaf.shutil, "which", return_value="C:/tex/pdflatex.exe"):
            self.assertEqual(overleaf.find_pdflatex(), "C:/tex/pdflatex.exe")


class ConfigTests(unittest.TestCase):
    def test_dotenv_never_overrides_and_reads_common_shapes(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / ".env"
            path.write_text("A=new\nB='quoted'\nexport C=\"x y\"\n# comment\nbadline\n\nD = spaced \n", encoding="utf-8")
            env = {"A": "keep"}
            load_dotenv(path, env)
            self.assertEqual(env, {"A": "keep", "B": "quoted", "C": "x y", "D": "spaced"})
            load_dotenv(Path(tmp) / "missing.env", env)

    def test_defaults_live_in_documents(self):
        config = load_config({"SUPABASE_URL": "https://x.supabase.co/", "SUPABASE_SERVICE_ROLE_KEY": "k", "SWEJOBS_USER_ID": ""}, folder=lambda name: None)
        base = Path.home() / "Documents" / "SweJobs"
        self.assertEqual(config.supabase_url, "https://x.supabase.co")
        self.assertIsNone(config.user_id)
        self.assertEqual(config.cv_master, base / "CV master.tex")
        self.assertEqual(config.output_dir, base / "Applications")
        self.assertEqual(config.downloads_dir, Path.home() / "Downloads")

    def test_moved_windows_folders_are_followed(self):
        moved = {DOCUMENTS: Path("E:/Docs"), DOWNLOADS: Path("D:/Downloads")}
        config = load_config({}, folder=moved.get)
        self.assertEqual(config.cv_master, Path("E:/Docs/SweJobs/CV master.tex"))
        self.assertEqual(config.downloads_dir, Path("D:/Downloads"))

    @unittest.skipUnless(os.name == "nt", "Windows only")
    def test_real_registry_lookup_returns_a_folder(self):
        self.assertIsNotNone(windows_folder(DOWNLOADS))
        self.assertIsNone(windows_folder("no-such-folder-name"))

    def test_settings_override_defaults(self):
        config = load_config({"SWEJOBS_CV_TEX": "D:/cv.tex", "SWEJOBS_OUTPUT_DIR": "D:/out", "SWEJOBS_DOWNLOADS": "D:/dl", "SWEJOBS_USER_ID": "u1"})
        self.assertEqual((config.cv_master, config.output_dir, config.downloads_dir, config.user_id), (Path("D:/cv.tex"), Path("D:/out"), Path("D:/dl"), "u1"))


if __name__ == "__main__":
    unittest.main()
