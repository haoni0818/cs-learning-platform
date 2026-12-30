"""Patrol 2026-12-30 12:16 regressions.

- Decorative Tabler icons in web/school.html lacked aria-hidden (the JS
  templates and voice page already set it), so assistive tech could
  announce empty icon-font glyphs next to the real labels.
- Small muted text in studio/chapter-run/chapter-class/daily/card-trail
  was 3.4-4.5:1 on its background, below WCAG AA 4.5:1 for small text.
- Dead top-level imports that the earlier patrol's substring check
  missed because the name also occurs in SQL / filenames / a worker
  string literal (peer_checkpoint.date, browser_smoke.json,
  memory_retrieval_smoke.sqlite3/statistics).
- index/pilot/voice pages had no favicon or theme-color, so browsers
  404ed /favicon.ico; the demo server now routes /favicon.svg to the
  existing bit-stack asset and the voice CSP allows same-origin images.
- The two question-bank submit buttons relied on the implicit default
  type; code-like inputs (question ID, syllabus codes, keyword search)
  lacked autocomplete/spellcheck/autocapitalize guards that the invite
  and username inputs already have.
"""
import ast
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

RE_EXPORTS = {
    ("production_store.py", "process_batch"),
    ("network_papers.py", "TITLES"),
}


def contrast(fg, bg):
    def luminance(hex6):
        def channel(c):
            c = int(c, 16) / 255
            return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

        r, g, b = (channel(hex6[i:i + 2]) for i in (0, 2, 4))
        return 0.2126 * r + 0.7152 * g + 0.0722 * b

    hi, lo = sorted((luminance(fg), luminance(bg)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


class DecorativeIconTests(unittest.TestCase):
    def test_all_tabler_icons_are_aria_hidden(self):
        offenders = []
        for path in sorted((ROOT / "web").rglob("*.html")) + sorted(
                (ROOT / "web").rglob("*.js")):
            for tag in re.finditer(r'<i class="ti [^"]*"[^>]*>',
                                   path.read_text("utf8")):
                if "aria-hidden" not in tag.group(0):
                    offenders.append(
                        f"{path.relative_to(ROOT)}: {tag.group(0)}")
        self.assertEqual(offenders, [])


class SmallTextContrastTests(unittest.TestCase):
    # (css file, selector pattern, background the text sits on)
    CASES = [
        ("studio.css", r"\.rv-chapter-row small\{[^}]*color:#([0-9a-f]{6})",
         "eaf5ed"),  # .starting row background, the darkest it sits on
        ("studio.css", r"\.studio-map \.rv-counter\{[^}]*color:#([0-9a-f]{6})",
         "ffffff"),
        ("chapter-run.css", r"\.cr-top span\{[^}]*color:#([0-9a-f]{6})",
         "ffffff"),
        ("chapter-class.css", r"\.cc-zero\{color:#([0-9a-f]{6})\}", "ffffff"),
        ("daily.css", r"\.dy-header p\{color:#([0-9a-f]{6})", "ffffff"),
        ("card-trail.css", r"\.cp-chapter b\{[^}]*color:#([0-9a-f]{6})",
         "f1f8f6"),  # hover background
        ("card-trail.css",
         r"\.cp-chapter\[aria-pressed=true\] b\{color:#([0-9a-f]{6})\}",
         "d9f8ec"),  # pressed background
    ]

    def test_muted_small_text_meets_aa(self):
        for name, pattern, bg in self.CASES:
            css = (ROOT / "web/school-ui" / name).read_text("utf8")
            match = re.search(pattern, css)
            self.assertIsNotNone(match, f"{name}: {pattern} not found")
            ratio = contrast(match.group(1), bg)
            self.assertGreaterEqual(
                ratio, 4.5,
                f"{name}: #{match.group(1)} is {ratio:.2f}:1 on #{bg}")


class DeadImportTests(unittest.TestCase):
    def test_no_dead_top_level_imports_by_ast_name(self):
        offenders = []
        for path in sorted(ROOT.glob("*.py")) + sorted(
                (ROOT / "scripts").glob("*.py")):
            source = path.read_text("utf8")
            lines = source.splitlines()
            tree = ast.parse(source)
            imported = {}
            for node in tree.body:
                if isinstance(node, ast.Import):
                    for alias in node.names:
                        imported[(alias.asname or alias.name)
                                 .split(".")[0]] = node.lineno
                elif isinstance(node, ast.ImportFrom):
                    if node.module == "__future__":
                        continue
                    for alias in node.names:
                        if alias.name != "*":
                            imported[alias.asname or alias.name] = node.lineno
            used = {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)}
            rel = path.relative_to(ROOT).as_posix()
            for name, line in imported.items():
                if "noqa" in lines[line - 1]:
                    continue  # explicit re-export, e.g. metrics.backlog_median
                if name not in used and (rel, name) not in RE_EXPORTS:
                    offenders.append(f"{rel}:{line} imports unused {name}")
        self.assertEqual(offenders, [])


class HeadAssetTests(unittest.TestCase):
    def test_every_page_declares_favicon_and_theme_color(self):
        for name in ("index.html", "pilot.html", "school.html",
                     "school-voice.html"):
            html = (ROOT / "web" / name).read_text("utf8")
            self.assertIn('rel="icon"', html, name)
            self.assertIn('name="theme-color"', html, name)

    def test_demo_server_routes_favicon_to_existing_asset(self):
        server = (ROOT / "server.py").read_text("utf8")
        self.assertIn("'/favicon.svg':('school-ui/bit-stack.svg'", server)
        self.assertTrue((ROOT / "web/school-ui/bit-stack.svg").exists())

    def test_voice_csp_allows_same_origin_favicon(self):
        voice = (ROOT / "production_voice.py").read_text("utf8")
        self.assertIn("img-src 'self'", voice)


class BankFormTests(unittest.TestCase):
    def test_submit_buttons_are_explicit(self):
        html = (ROOT / "web/school.html").read_text("utf8")
        self.assertIn('<button type="submit" aria-label="Find"', html)
        self.assertIn('<button type="submit" id="bank-publish">', html)

    def test_code_like_inputs_skip_autocorrect(self):
        html = (ROOT / "web/school.html").read_text("utf8")
        for element_id in ("bank-id", "bank-topics", "pf-f-kw",
                           "search-questions"):
            tag = re.search(rf'<input[^>]*id="{element_id}"[^>]*>', html)
            self.assertIsNotNone(tag, element_id)
            self.assertIn('autocomplete="off"', tag.group(0), element_id)
            self.assertIn('spellcheck="false"', tag.group(0), element_id)


if __name__ == "__main__":
    unittest.main()
