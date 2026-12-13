"""Tailor a CV written in Jake Gutierrez's LaTeX layout without breaking its look.

The assistant proposes exact find/replace edits. This module applies them to a copy of the master CV
under guardrails that keep the page full, on one page, in the same fonts and spacing:
- nothing before \\begin{document} can change (fonts, margins, packages);
- a replacement may only use LaTeX commands that the replaced text already used;
- bullets, headings and sections keep their count unless the caller allows a change;
- estimated lines may not grow, and may shrink by at most one;
- project and job headings must still fit on their single line;
- bare LaTeX specials (& % # _ and currency $) are escaped;
- words that look like skills or names and don't appear in the master CV come back as warnings.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field

BEGIN_DOCUMENT = "\\begin{document}"

# Characters per line at \small in Jake's layout (letter paper, 0.5in margins, 11pt base).
CHARS_PER_LINE = {"item": 112, "para": 120, "skill": 112}
# Visible characters that fit on a heading's single tabular line (left and right cells together).
HEADING_MAX_CHARS = 92
MAX_SHRINK_LINES = 1
STRUCTURE_TOKENS = ("resumeItem", "resumeSubheading", "resumeProjectHeading", "section", "begin", "end", "item")

_COMMAND_RE = re.compile(r"\\([A-Za-z]+)")
_COMMENT_RE = re.compile(r"(?<!\\)%.*$", re.MULTILINE)


@dataclass(frozen=True)
class Edit:
    find: str
    replace: str


@dataclass
class TailorResult:
    tex: str
    applied: int = 0
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    lines_before: int = 0
    lines_after: int = 0


def split_document(tex: str) -> tuple[str, str]:
    """(preamble, body) where body starts at \\begin{document}."""
    index = tex.find(BEGIN_DOCUMENT)
    if index < 0:
        raise ValueError("The CV has no \\begin{document}.")
    return tex[:index], tex[index:]


def _brace_arg(text: str, open_index: int) -> tuple[int, int] | None:
    """(start, end) of the content of the {...} group opening at open_index, honouring nesting and \\{."""
    if open_index >= len(text) or text[open_index] != "{":
        return None
    depth = 0
    i = open_index
    while i < len(text):
        char = text[i]
        if char == "\\":
            i += 2
            continue
        if char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                return open_index + 1, i
        i += 1
    return None


def _next_group(text: str, index: int) -> tuple[int, int] | None:
    """The next {...} group at or after index, skipping whitespace only."""
    while index < len(text) and text[index] in " \t\r\n":
        index += 1
    return _brace_arg(text, index)


def _strip_hrefs(text: str) -> str:
    out: list[str] = []
    i = 0
    while True:
        j = text.find("\\href{", i)
        if j < 0:
            out.append(text[i:])
            return "".join(out)
        out.append(text[i:j])
        url = _brace_arg(text, j + len("\\href"))
        if not url:
            out.append(text[j:])
            return "".join(out)
        label = _next_group(text, url[1] + 1)
        if not label:
            out.append(text[j:])
            return "".join(out)
        out.append(text[label[0] : label[1]])
        i = label[1] + 1


def visible_text(latex: str) -> str:
    """Roughly what a reader sees: commands, braces and spacing arguments removed."""
    text = _COMMENT_RE.sub("", latex)
    text = _strip_hrefs(text)
    text = re.sub(r"\\(?:vspace|hspace|setlength|addtolength)\*?\{[^{}]*\}", " ", text)
    text = re.sub(r"\\(?:begin|end)\{[^{}]*\}(?:\[[^\]]*\])?(?:\{[^{}]*\})?", " ", text)
    text = text.replace("$|$", "|").replace("\\\\", " ")
    text = re.sub(r"\\([&%#_$])", r"\1", text)
    text = text.replace("$", "").replace("--", "–").replace("~", " ")
    text = re.sub(r"\\[A-Za-z]+\*?", " ", text)
    text = text.replace("{", "").replace("}", "")
    return re.sub(r"\s+", " ", text).strip()


def estimate_lines(text: str, chars_per_line: int) -> int:
    return math.ceil(len(text) / chars_per_line) if text else 0


def escape_latex_text(text: str) -> str:
    """Escape bare & % # _ and currency $ (\\$200). URLs inside \\href{...} are left as written."""
    out: list[str] = []
    i = 0
    while i < len(text):
        if text.startswith("\\href{", i):
            url = _brace_arg(text, i + len("\\href"))
            if url:
                out.append(text[i : url[1] + 1])
                i = url[1] + 1
                continue
        char = text[i]
        previous = text[i - 1] if i else ""
        if char in "&%#_" and previous != "\\":
            out.append("\\" + char)
        elif char == "$" and previous != "\\" and i + 1 < len(text) and text[i + 1].isdigit():
            out.append("\\$")
        else:
            out.append(char)
        i += 1
    return "".join(out)


@dataclass(frozen=True)
class _Unit:
    kind: str  # item | para | skill | heading
    text: str  # visible text


def _units(body: str) -> list[_Unit]:
    units: list[_Unit] = []
    for match in re.finditer(r"\\resumeItem\s*\{", body):
        span = _brace_arg(body, match.end() - 1)
        if span:
            units.append(_Unit("item", visible_text(body[span[0] : span[1]])))
    for match in re.finditer(r"\\resumeProjectHeading\b", body):
        left = _next_group(body, match.end())
        right = _next_group(body, left[1] + 1) if left else None
        if left:
            text = visible_text(body[left[0] : left[1]]) + " " + (visible_text(body[right[0] : right[1]]) if right else "")
            units.append(_Unit("heading", text.strip()))
    for match in re.finditer(r"\\resumeSubheading\b", body):
        cells: list[str] = []
        index = match.end()
        for _ in range(4):
            group = _next_group(body, index)
            if not group:
                break
            cells.append(visible_text(body[group[0] : group[1]]))
            index = group[1] + 1
        if len(cells) == 4:
            units.append(_Unit("heading", f"{cells[0]} {cells[1]}".strip()))
            units.append(_Unit("heading", f"{cells[2]} {cells[3]}".strip()))
    for match in re.finditer(r"\\small\s*\{", body):
        span = _brace_arg(body, match.end() - 1)
        if not span:
            continue
        content = body[span[0] : span[1]]
        if "\\item" in content:
            inner = re.search(r"\\item\s*\{", content)
            inner_span = _brace_arg(content, inner.end() - 1) if inner else None
            block = content[inner_span[0] : inner_span[1]] if inner_span else content
            for line in block.split("\\\\"):
                text = visible_text(line)
                if text:
                    units.append(_Unit("skill", text))
        else:
            units.append(_Unit("para", visible_text(content)))
    return units


def _line_budget(body: str) -> int:
    return sum(estimate_lines(unit.text, CHARS_PER_LINE[unit.kind]) for unit in _units(body) if unit.kind in CHARS_PER_LINE)


def _structure(body: str) -> dict[str, int]:
    return {token: len(re.findall(r"\\" + token + r"(?![A-Za-z])", body)) for token in STRUCTURE_TOKENS}


_TECH_HINT = re.compile(r"[0-9+#/]|\.[A-Za-z]")
_WORD_RE = re.compile(r"[A-Za-z][A-Za-z0-9+#./-]*[A-Za-z0-9+#]|[A-Za-z]")


def _new_terms(replacement_visible: str, known_words: set[str]) -> list[str]:
    """Capitalised or technical-looking words that the master CV never mentions."""
    found: list[str] = []
    sentence_start = True
    for token in re.findall(r"\S+", replacement_visible):
        word_match = _WORD_RE.search(token)
        ends_sentence = token.endswith((".", "!", "?", ":"))
        if word_match:
            word = word_match.group(0).rstrip(".")
            looks_named = word[:1].isupper() and not sentence_start
            looks_technical = bool(_TECH_HINT.search(word)) or any(c.isupper() for c in word[1:]) or (len(word) > 1 and word.isupper())
            if (looks_named or looks_technical) and word.lower() not in known_words and word not in found:
                found.append(word)
        sentence_start = ends_sentence
    return found


def apply_edits(
    master_tex: str,
    edits: list[Edit],
    *,
    allow_structure_change: bool = False,
    max_shrink_lines: int = MAX_SHRINK_LINES,
) -> TailorResult:
    """Apply edits in order to the body of master_tex. Any error leaves the CV unchanged."""
    preamble, body = split_document(master_tex)
    original_body = body
    errors: list[str] = []
    warnings: list[str] = []
    known_words = {word.lower().rstrip(".") for word in re.findall(r"\S+", visible_text(original_body))}
    known_words |= {match.group(0).lower() for match in _WORD_RE.finditer(visible_text(original_body))}
    applied = 0

    for number, edit in enumerate(edits, start=1):
        if not edit.find:
            errors.append(f"Edit {number}: `find` is empty.")
            continue
        count = body.count(edit.find)
        if count == 0:
            errors.append(f"Edit {number}: text not found in the CV body: «{edit.find[:80]}». Copy it exactly from the master CV.")
            continue
        if count > 1:
            errors.append(f"Edit {number}: text appears {count} times; include more of the surrounding words so it matches once.")
            continue
        if edit.replace.count("^") > edit.find.count("^"):
            # TeX reads ^^5c as a backslash, which would slip a command past the check below.
            errors.append(f"Edit {number}: adds a ^ character, which LaTeX can turn into a command. Only reword the text.")
            continue
        added_commands = sorted(set(_COMMAND_RE.findall(edit.replace)) - set(_COMMAND_RE.findall(edit.find)))
        if added_commands:
            listed = ", ".join("\\" + name for name in added_commands)
            errors.append(f"Edit {number}: adds LaTeX command(s) {listed}, which change the layout or fonts. Only reword the text.")
            continue
        replacement = escape_latex_text(edit.replace)
        new_terms = _new_terms(visible_text(replacement), known_words)
        if new_terms:
            warnings.append(f"Edit {number}: not in your CV: {', '.join(new_terms)}. Keep only what is true.")
        body = body.replace(edit.find, replacement, 1)
        applied += 1

    before_structure = _structure(original_body)
    after_structure = _structure(body)
    if not errors and before_structure != after_structure and not allow_structure_change:
        changed = ", ".join(
            f"{token} {before_structure[token]}→{after_structure[token]}"
            for token in STRUCTURE_TOKENS
            if before_structure[token] != after_structure[token]
        )
        errors.append(f"These edits change the number of bullets or sections ({changed}). Keep the same bullets and reword them instead.")

    lines_before = _line_budget(original_body)
    lines_after = _line_budget(body)
    if not errors:
        if lines_after > lines_before:
            errors.append(
                f"These edits add about {lines_after - lines_before} line(s), so the CV would run past one page. "
                "Shorten another bullet by the same amount."
            )
        elif lines_after < lines_before - max_shrink_lines:
            errors.append(
                f"These edits remove about {lines_before - lines_after} lines and would leave white space at the bottom of the page. "
                "Keep bullets about as long as before."
            )
        before_headings = {unit.text for unit in _units(original_body) if unit.kind == "heading"}
        for unit in _units(body):
            if unit.kind == "heading" and unit.text not in before_headings and len(unit.text) > HEADING_MAX_CHARS:
                errors.append(f"The heading «{unit.text[:60]}…» no longer fits on its line ({len(unit.text)} characters). Shorten it.")

    if errors:
        return TailorResult(master_tex, 0, errors, warnings, lines_before, lines_before)
    return TailorResult(preamble + body, applied, [], warnings, lines_before, lines_after)
