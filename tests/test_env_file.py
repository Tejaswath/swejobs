from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from pipeline.settings import load_env_file


class LoadEnvFileTests(unittest.TestCase):
    def _write(self, text: str) -> Path:
        handle = tempfile.NamedTemporaryFile("w", suffix=".env", delete=False, encoding="utf-8", newline="")
        handle.write(text)
        handle.close()
        self.addCleanup(os.unlink, handle.name)
        return Path(handle.name)

    def test_parses_quotes_comments_export_and_crlf(self) -> None:
        path = self._write(
            "# comment\r\n"
            "SWJ_A=plain\r\n"
            'SWJ_B="quoted # not a comment"\r\n'
            "export SWJ_C='single'\r\n"
            "SWJ_D=value # trailing comment\r\n"
            "\r\n"
            "not a pair\r\n"
        )
        with mock.patch.dict(os.environ, {}, clear=True):
            loaded = load_env_file(path)
            self.assertEqual(loaded, 4)
            self.assertEqual(os.environ["SWJ_A"], "plain")
            self.assertEqual(os.environ["SWJ_B"], "quoted # not a comment")
            self.assertEqual(os.environ["SWJ_C"], "single")
            self.assertEqual(os.environ["SWJ_D"], "value")

    def test_existing_environment_wins(self) -> None:
        path = self._write("SWJ_KEY=from_file\n")
        with mock.patch.dict(os.environ, {"SWJ_KEY": "from_secret"}, clear=True):
            self.assertEqual(load_env_file(path), 0)
            self.assertEqual(os.environ["SWJ_KEY"], "from_secret")

    def test_missing_file_is_noop(self) -> None:
        self.assertEqual(load_env_file(Path(tempfile.gettempdir()) / "swejobs-does-not-exist.env"), 0)


if __name__ == "__main__":
    unittest.main()
