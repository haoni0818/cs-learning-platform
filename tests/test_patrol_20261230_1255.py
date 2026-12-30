"""Patrol 2026-12-30 12:55 regressions.

- Twenty static school.html buttons had no explicit type, so they would
  default to submit if ever moved inside a form; the two demo voice
  dialogs had no accessible name.
- JS-built search fields (and the two static school searches) lacked the
  autocomplete/spellcheck/autocapitalize guards the code-like static
  inputs already carry, so iOS could capitalise or underline topic codes
  such as SQL/FIFO; single-line answer fields had no enterkeyhint.
- The pilot account-id input lacked spellcheck/autocapitalize guards.
- Header gaps: the voice page lacked nosniff, the demo server lacked
  Referrer-Policy, the class-park preview lacked both, and the material
  PDF / question-image responses lacked one or both.
- Notes tables appended header cells with no scope and no thead/tbody;
  the lesson-path progressbar omitted aria-valuemin.
- The sidebar "Workspace" label (3.47:1 on the sidebar) and the future
  stamp number (3.28:1) were below WCAG AA for small text.
- Dead CSS for removed UI (co-invite, co-dialog, sp-mission, sp-origin)
  and decorative images without intrinsic dimensions (layout shift).
"""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read(*parts):
    return ROOT.joinpath(*parts).read_text("utf8")


class ButtonAndDialogTests(unittest.TestCase):
    def test_every_static_school_button_declares_type(self):
        html = read("web", "school.html")
        buttons = re.findall(r"<button\b[^>]*>", html)
        self.assertTrue(buttons)
        for button in buttons:
            self.assertIn("type=", button, button)

    def test_demo_voice_dialogs_are_named(self):
        js = read("web", "app.js")
        self.assertIn("dialog.setAttribute('aria-label','Voice tutor')", js)
        self.assertIn("dialog.setAttribute('aria-label','Live AI tutor')", js)


class SearchFieldGuardTests(unittest.TestCase):
    def test_js_search_fields_carry_input_guards(self):
        cases = [
            (("web", "school-ui", "card-trail.js"), "input"),
            (("web", "school-ui", "exam-badges.js"), "input"),
            (("web", "school-ui", "insights.js"), "search"),
            (("web", "school-ui", "study-map.js"), "find"),
            (("web", "school-ui", "revision.js"), "input"),
            (("web", "school-ui", "creator.js"), "q"),
            (("web", "school-ui", "daily-brief.js"), "input"),
            (("web", "workspace.js"), "q"),
            (("web", "workspace.js"), "search"),
        ]
        for parts, name in cases:
            js = read(*parts)
            for guard in ("autocomplete='off'", "spellcheck=false",
                          "autocapitalize='none'", "enterKeyHint='search'"):
                self.assertIn(f"{name}.{guard}", js, (parts, guard))

    def test_static_search_and_pilot_inputs_carry_guards(self):
        html = read("web", "school.html")
        for field in ("pf-f-kw", "search-questions"):
            tag = re.search(rf'<input[^>]*id="{field}"[^>]*>', html)
            self.assertIsNotNone(tag, field)
            self.assertIn('autocapitalize="none"', tag.group(0))
            self.assertIn('enterkeyhint="search"', tag.group(0))
        pilot = read("web", "pilot.html")
        username = re.search(r'<input name="username"[^>]*>', pilot)
        self.assertIsNotNone(username)
        self.assertIn('spellcheck="false"', username.group(0))
        self.assertIn('autocapitalize="none"', username.group(0))

    def test_single_line_answer_fields_hint_done(self):
        self.assertIn("answer.enterKeyHint='done'",
                      read("web", "school-ui", "chapter-run.js"))
        revision = read("web", "school-ui", "revision.js")
        self.assertIn("input.enterKeyHint='done'", revision)
        self.assertIn("input.spellcheck=false", revision)


class HeaderTests(unittest.TestCase):
    def test_voice_page_sends_nosniff(self):
        self.assertIn('"X-Content-Type-Options": "nosniff"',
                      read("production_voice.py"))

    def test_demo_server_sends_no_referrer(self):
        self.assertIn("send_header('Referrer-Policy','no-referrer')",
                      read("server.py"))

    def test_park_preview_sends_both_headers(self):
        home = read("home_preview.py")
        self.assertIn('"X-Content-Type-Options": "nosniff"', home)
        self.assertIn('"Referrer-Policy": "no-referrer"', home)

    def test_material_pdf_and_question_image_headers(self):
        materials = read("course_materials.py")
        self.assertIn('"X-Content-Type-Options": "nosniff"', materials)
        self.assertIn('"Referrer-Policy": "no-referrer"', materials)
        self.assertIn('"Referrer-Policy": "no-referrer"',
                      read("production_bank.py"))


class SemanticsAndContrastTests(unittest.TestCase):
    def test_notes_table_header_scope_and_sections(self):
        js = read("web", "school-ui", "notes.js")
        self.assertIn("const head=add(table,'thead'),body=add(table,'tbody');", js)
        self.assertIn("if(!i)c.scope='col';", js)

    def test_lesson_path_progressbar_declares_minimum(self):
        js = read("web", "school-ui", "lesson-path.js")
        self.assertIn("progress.setAttribute('aria-valuemin','0');", js)

    def test_muted_small_text_meets_aa_on_real_background(self):
        studio = read("web", "school-ui", "studio.css")
        self.assertIn(
            '#topbar .top-links:before{content:"Workspace";'
            'font-weight:500;font-size:12px;color:#5f6f6a;', studio)
        lesson = read("web", "school-ui", "lesson-path.css")
        self.assertIn(
            ".sp-stampbar .sp-stamps div.sp-stamp b"
            "{background:#f6f8f7;color:#5c6f67}", lesson)


class DeadCssAndImageTests(unittest.TestCase):
    def test_removed_ui_css_is_gone(self):
        community = read("web", "school-ui", "community.css")
        self.assertNotIn("co-invite", community)
        self.assertNotIn("co-dialog", community)
        study = read("web", "school-ui", "study-plan.css")
        self.assertNotIn("sp-mission", study)
        self.assertNotIn("sp-origin", study)

    def test_decorative_images_declare_dimensions(self):
        cases = [
            (("web", "school-ui", "card-trail.js"), "img.width=354;img.height=263;"),
            (("web", "school-ui", "chapter-run.js"), "img.width=240;img.height=176;"),
            (("web", "school-ui", "daily.js"), "img.width=190;img.height=142;"),
            (("web", "school-ui", "recall.js"), "image.width=190;image.height=142;"),
        ]
        for parts, needle in cases:
            self.assertIn(needle, read(*parts), parts)


if __name__ == "__main__":
    unittest.main()
