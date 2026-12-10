"""Cover letters as a one-page PDF (fpdf2) and an editable .docx (python-docx). No Word automation."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

_FONT_DIR = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
_SERIF = {"": "georgia.ttf", "B": "georgiab.ttf"}
_ASCII = str.maketrans({"–": "-", "—": "-", "‘": "'", "’": "'", "“": '"', "”": '"', "…": "...", "•": "-", "\u00a0": " "})


@dataclass(frozen=True)
class Letter:
    name: str
    contact: list[str]
    date: str
    recipient: list[str]
    greeting: str
    paragraphs: list[str]
    closing: str


def word_count(letter: Letter) -> int:
    return sum(len(paragraph.split()) for paragraph in letter.paragraphs)


def write_pdf(letter: Letter, path: Path) -> int:
    """Writes the PDF; returns its page count."""
    from fpdf import FPDF

    pdf = FPDF(format="A4", unit="mm")
    pdf.set_margins(24, 22, 24)
    pdf.set_auto_page_break(True, margin=20)
    family = "Times"
    unicode_ok = False
    if all((_FONT_DIR / name).exists() for name in _SERIF.values()):
        for style, name in _SERIF.items():
            pdf.add_font("LetterSerif", style, str(_FONT_DIR / name))
        family = "LetterSerif"
        unicode_ok = True

    def clean(text: str) -> str:
        return text if unicode_ok else text.translate(_ASCII).encode("latin-1", "replace").decode("latin-1")

    pdf.add_page()
    pdf.set_text_color(20, 20, 20)
    pdf.set_font(family, "B", 18)
    pdf.cell(0, 9, clean(letter.name), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font(family, "", 9.5)
    pdf.set_text_color(90, 90, 90)
    pdf.multi_cell(0, 5, clean("  |  ".join(part for part in letter.contact if part)), new_x="LMARGIN", new_y="NEXT")
    y = pdf.get_y() + 2.5
    pdf.set_draw_color(170, 170, 170)
    pdf.line(pdf.l_margin, y, pdf.w - pdf.r_margin, y)
    pdf.set_y(y + 7)

    pdf.set_text_color(20, 20, 20)
    pdf.set_font(family, "", 10.5)
    pdf.cell(0, 5.5, clean(letter.date), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)
    for line in letter.recipient:
        pdf.multi_cell(0, 5.5, clean(line), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(5)
    pdf.set_font(family, "", 11)
    pdf.multi_cell(0, 6, clean(letter.greeting), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2.5)
    for paragraph in letter.paragraphs:
        pdf.multi_cell(0, 6, clean(paragraph.strip()), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)
    pdf.ln(1)
    pdf.multi_cell(0, 6, clean(letter.closing), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1)
    pdf.set_font(family, "B", 11)
    pdf.cell(0, 6, clean(letter.name), new_x="LMARGIN", new_y="NEXT")
    path.parent.mkdir(parents=True, exist_ok=True)
    pdf.output(str(path))
    return pdf.pages_count


def write_docx(letter: Letter, path: Path) -> None:
    from docx import Document
    from docx.enum.text import WD_BREAK
    from docx.shared import Mm, Pt, RGBColor

    document = Document()
    section = document.sections[0]
    section.page_width, section.page_height = Mm(210), Mm(297)
    section.left_margin = section.right_margin = Mm(24)
    section.top_margin, section.bottom_margin = Mm(22), Mm(20)
    style = document.styles["Normal"]
    style.font.name = "Georgia"
    style.font.size = Pt(11)
    style.paragraph_format.space_after = Pt(6)

    name = document.add_paragraph()
    run = name.add_run(letter.name)
    run.bold = True
    run.font.size = Pt(18)
    name.paragraph_format.space_after = Pt(2)
    contact = document.add_paragraph()
    contact_run = contact.add_run("  |  ".join(part for part in letter.contact if part))
    contact_run.font.size = Pt(9.5)
    contact_run.font.color.rgb = RGBColor(90, 90, 90)
    contact.paragraph_format.space_after = Pt(14)

    document.add_paragraph(letter.date)
    recipient = document.add_paragraph()
    for index, line in enumerate(letter.recipient):
        if index:
            recipient.add_run().add_break(WD_BREAK.LINE)
        recipient.add_run(line)
    recipient.paragraph_format.space_after = Pt(12)
    document.add_paragraph(letter.greeting)
    for paragraph in letter.paragraphs:
        document.add_paragraph(paragraph.strip())
    document.add_paragraph(letter.closing)
    signature = document.add_paragraph()
    signature.add_run(letter.name).bold = True
    path.parent.mkdir(parents=True, exist_ok=True)
    document.save(str(path))
