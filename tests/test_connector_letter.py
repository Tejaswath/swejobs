import tempfile
import unittest
from pathlib import Path
from unittest import mock

try:
    import docx
    import fpdf  # noqa: F401
except ImportError:  # connector-only dependencies, not installed in the pipeline's CI
    raise unittest.SkipTest("fpdf2 and python-docx are connector-only dependencies")

from connector import letter as letter_module
from connector.letter import Letter, word_count, write_docx, write_pdf

BODY = (
    "I am applying for the junior developer role in Malmö – the “learning first” setup is what I am looking for. "
    "Over the last year I built and ran a small data pipeline end to end, wrote its tests, and documented it. "
)


def make_letter(paragraphs: list[str]) -> Letter:
    return Letter(
        name="Alex Doe",
        contact=["Stockholm", "+46 70 000 00 00", "alex@example.com", ""],
        date="10 December 2026",
        recipient=["Runius Design AB", "Re: Junior developer (Platsbanken ad 31808164)"],
        greeting="Dear Hiring Team,",
        paragraphs=paragraphs,
        closing="Best regards,",
    )


class LetterTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_normal_letter_fits_one_page(self):
        letter = make_letter([BODY * 2, BODY * 2, BODY])
        self.assertGreater(word_count(letter), 150)
        self.assertEqual(write_pdf(letter, self.dir / "a" / "letter.pdf"), 1)
        self.assertTrue((self.dir / "a" / "letter.pdf").read_bytes().startswith(b"%PDF"))

    def test_long_letter_spills_over(self):
        self.assertGreaterEqual(write_pdf(make_letter([BODY * 6] * 4), self.dir / "long.pdf"), 2)

    def test_without_georgia_falls_back_to_a_core_font(self):
        with mock.patch.object(letter_module, "_FONT_DIR", self.dir / "no-fonts"):
            pages = write_pdf(make_letter([BODY + " Łódź … ‘quotes’"]), self.dir / "fallback.pdf")
        self.assertEqual(pages, 1)

    def test_docx_has_every_part_in_order(self):
        path = self.dir / "letter.docx"
        write_docx(make_letter(["First paragraph.", "Second paragraph."]), path)
        texts = [paragraph.text for paragraph in docx.Document(str(path)).paragraphs]
        joined = "\n".join(texts)
        for part in ("Alex Doe", "Stockholm  |  +46 70 000 00 00  |  alex@example.com", "10 December 2026", "Runius Design AB\nRe: Junior developer", "Dear Hiring Team,", "Best regards,"):
            self.assertIn(part, joined)
        self.assertLess(texts.index("First paragraph."), texts.index("Second paragraph."))


if __name__ == "__main__":
    unittest.main()
