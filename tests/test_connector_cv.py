import unittest
from pathlib import Path

from connector.cv import (
    Edit,
    apply_edits,
    escape_latex_text,
    estimate_lines,
    split_document,
    visible_text,
)

FIXTURE = (Path(__file__).parent / "fixtures" / "jake_cv.tex").read_text(encoding="utf-8")

ITEM_1 = "Built a Python service that ingests sensor logs from 40 test rigs and flags failing runs before engineers start their day."
ITEM_2 = "Wrote integration tests with pytest and GitHub Actions, cutting failed releases from four a month to one."


class SplitAndTextTests(unittest.TestCase):
    def test_split_document_keeps_preamble_and_body(self):
        preamble, body = split_document(FIXTURE)
        self.assertTrue(preamble.endswith("%-------------------------------------------\n"))
        self.assertTrue(body.startswith("\\begin{document}"))
        self.assertEqual(preamble + body, FIXTURE)

    def test_split_document_without_begin_document_raises(self):
        with self.assertRaises(ValueError):
            split_document("\\documentclass{article} no body")

    def test_visible_text_drops_commands_and_keeps_words(self):
        self.assertEqual(visible_text(r"\textbf{Trail Planner} $|$ \emph{Python, FastAPI}"), "Trail Planner | Python, FastAPI")
        self.assertEqual(visible_text(r"\href{https://x.io/a_b}{\underline{x.io}} R\&D 64\% -- now"), "x.io R&D 64% – now")

    def test_estimate_lines_rounds_up_per_width(self):
        self.assertEqual(estimate_lines("a" * 10, 112), 1)
        self.assertEqual(estimate_lines("a" * 112, 112), 1)
        self.assertEqual(estimate_lines("a" * 113, 112), 2)
        self.assertEqual(estimate_lines("", 112), 0)


class EscapeTests(unittest.TestCase):
    def test_escapes_bare_specials(self):
        self.assertEqual(escape_latex_text("R&D with 100% coverage in C# and file_name"), r"R\&D with 100\% coverage in C\# and file\_name")

    def test_leaves_escaped_specials_and_math_pipe(self):
        self.assertEqual(escape_latex_text(r"R\&D $|$ 64\%"), r"R\&D $|$ 64\%")

    def test_escapes_currency_dollar_only(self):
        self.assertEqual(escape_latex_text("saved $200 a month"), r"saved \$200 a month")

    def test_leaves_href_url_untouched(self):
        self.assertEqual(
            escape_latex_text(r"\href{https://github.com/a_b?x=1&y=2}{repo_link}"),
            r"\href{https://github.com/a_b?x=1&y=2}{repo\_link}",
        )


class ApplyEditsTests(unittest.TestCase):
    def test_same_length_rephrase_is_applied_and_preamble_is_untouched(self):
        new_item = "Built a Python service that reads sensor logs from 40 test rigs and flags failing test runs before engineers start."
        result = apply_edits(FIXTURE, [Edit(ITEM_1, new_item)])
        self.assertEqual(result.errors, [])
        self.assertIn(new_item, result.tex)
        self.assertNotIn(ITEM_1, result.tex)
        self.assertEqual(split_document(result.tex)[0], split_document(FIXTURE)[0])
        self.assertEqual(result.applied, 1)

    def test_missing_find_is_an_error_and_nothing_changes(self):
        result = apply_edits(FIXTURE, [Edit("This sentence is not in the CV.", "Anything")])
        self.assertEqual(len(result.errors), 1)
        self.assertIn("not found", result.errors[0])
        self.assertEqual(result.tex, FIXTURE)

    def test_ambiguous_find_is_an_error(self):
        result = apply_edits(FIXTURE, [Edit("PostgreSQL", "MySQL")])
        self.assertEqual(len(result.errors), 1)
        self.assertIn("appears 3 times", result.errors[0])

    def test_preamble_text_cannot_be_edited(self):
        result = apply_edits(FIXTURE, [Edit("\\usepackage{latexsym}", "\\usepackage{lmodern}")])
        self.assertIn("not found", result.errors[0])

    def test_new_layout_command_is_rejected(self):
        result = apply_edits(FIXTURE, [Edit(ITEM_2, ITEM_2 + " \\vspace{4pt}")])
        self.assertEqual(len(result.errors), 1)
        self.assertIn("\\vspace", result.errors[0])

    def test_caret_notation_cannot_smuggle_a_command(self):
        for sneaky in ("^^5cinput{C:/secret/.env}", "^^5cimmediate^^5cpdfobj file{.env}", "x^^"):
            result = apply_edits(FIXTURE, [Edit(ITEM_2, ITEM_2 + " " + sneaky)])
            self.assertEqual(len(result.errors), 1, sneaky)
            self.assertIn("^", result.errors[0])
            self.assertEqual(result.tex, FIXTURE)

    def test_font_change_is_rejected(self):
        result = apply_edits(FIXTURE, [Edit("Example Robotics", "\\textbf{Example Robotics}")])
        self.assertIn("\\textbf", result.errors[0])

    def test_removing_a_bullet_needs_permission(self):
        whole = "\\resumeItem{" + ITEM_2 + "}"
        blocked = apply_edits(FIXTURE, [Edit(whole, "")])
        self.assertTrue(any("bullets" in error for error in blocked.errors))
        allowed = apply_edits(FIXTURE, [Edit(whole, "")], allow_structure_change=True)
        self.assertFalse(any("bullets" in error for error in allowed.errors))

    def test_growing_a_bullet_by_a_line_is_rejected(self):
        longer = ITEM_1 + " It also writes a short daily report that the hardware team reads first thing in the morning stand-up meeting."
        result = apply_edits(FIXTURE, [Edit(ITEM_1, longer)])
        self.assertTrue(any("one page" in error for error in result.errors), result.errors)

    def test_shrinking_two_lines_is_rejected_as_white_space(self):
        summary = "Software engineer with an MSc in Computer Science who builds Python services and React interfaces"
        edits = [Edit(ITEM_1, "Built a log service."), Edit(summary, "Software engineer")]
        result = apply_edits(FIXTURE, edits)
        self.assertTrue(any("white space" in error for error in result.errors), result.errors)

    def test_shrinking_one_line_is_allowed(self):
        result = apply_edits(FIXTURE, [Edit(ITEM_1, "Built a Python service that flags failing test-rig runs before engineers start their day.")])
        self.assertEqual(result.errors, [])
        self.assertEqual(result.lines_after, result.lines_before - 1)

    def test_specials_in_replacement_are_escaped(self):
        new_item = "Built a Python service for R&D that ingests sensor logs from 40 test rigs and flags 100% of failing runs early."
        result = apply_edits(FIXTURE, [Edit(ITEM_1, new_item)])
        self.assertEqual(result.errors, [])
        self.assertIn(r"R\&D", result.tex)
        self.assertIn(r"100\%", result.tex)

    def test_terms_missing_from_the_cv_are_warned_about(self):
        new_item = "Built a Python service on Kubernetes that ingests sensor logs from 40 test rigs and flags failing runs early on."
        result = apply_edits(FIXTURE, [Edit(ITEM_1, new_item)])
        self.assertEqual(result.errors, [])
        self.assertTrue(any("Kubernetes" in warning for warning in result.warnings), result.warnings)
        self.assertFalse(any("Python" in warning for warning in result.warnings))

    def test_overlong_project_heading_is_rejected(self):
        heading = r"\textbf{Trail Planner} $|$ \emph{Python, FastAPI, PostgreSQL}"
        longer = r"\textbf{Trail Planner} $|$ \emph{Python, FastAPI, PostgreSQL, React, TypeScript, Docker, GitHub Actions, Azure, Redis}"
        result = apply_edits(FIXTURE, [Edit(heading, longer)])
        self.assertTrue(any("heading" in error for error in result.errors), result.errors)

    def test_edits_apply_in_order(self):
        result = apply_edits(
            FIXTURE,
            [
                Edit("Example Robotics", "Example Robotics AB"),
                Edit("Example Robotics AB", "Example Robotics"),
            ],
        )
        self.assertEqual(result.errors, [])
        self.assertEqual(result.tex, FIXTURE)

    def test_empty_find_is_an_error(self):
        result = apply_edits(FIXTURE, [Edit("", "x")])
        self.assertIn("empty", result.errors[0])


if __name__ == "__main__":
    unittest.main()


class CompilePdfTests(unittest.TestCase):
    def test_pdflatex_runs_without_shell_escape_and_with_restricted_file_access(self):
        import tempfile
        from unittest import mock

        from connector import overleaf

        with tempfile.TemporaryDirectory() as folder:
            tex = Path(folder) / "cv.tex"
            tex.write_text("x", encoding="utf-8")
            tex.with_suffix(".pdf").write_bytes(b"%PDF")
            with mock.patch.object(overleaf.subprocess, "run") as run:
                run.return_value = mock.Mock(returncode=0, stdout="", stderr="")
                overleaf.compile_pdf(tex, "pdflatex")
        args, kwargs = run.call_args
        self.assertIn("-no-shell-escape", args[0])
        self.assertEqual(kwargs["env"]["openin_any"], "p")
        self.assertEqual(kwargs["env"]["openout_any"], "p")
