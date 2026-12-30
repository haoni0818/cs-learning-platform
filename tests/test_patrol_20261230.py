"""Patrol 2026-12-30 regressions: school head assets, placeholder contrast,
and dead top-level imports.

- web/school.html must declare the favicon that production_api already
  routes (/ui/bit-stack.svg) so browsers stop 404ing /favicon.ico, plus a
  theme-color matching the school canvas.
- Every ::placeholder colour in the school UI must reach WCAG AA 4.5:1
  against white (the lightest input background in use); the paper-filter
  keyword placeholder was 2.28:1.
- Top-level imports that nothing references are dead weight and hide real
  dependencies. Intentional re-exports are allowlisted with their reason.
"""
import ast
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# (module file, imported name) -> why it stays despite no local reference.
RE_EXPORTS = {
    ("production_store.py", "process_batch"):
        "deploy/failure_drill.py imports it from production_store",
    ("network_papers.py", "TITLES"):
        "paper_practice.py / recall.py read network_papers.TITLES",
}


def contrast_vs_white(hex6):
    def channel(c):
        c = int(c, 16) / 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = (channel(hex6[i:i + 2]) for i in (0, 2, 4))
    luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
    return 1.05 / (luminance + 0.05)


class SchoolHeadTests(unittest.TestCase):
    def test_favicon_points_at_routed_asset(self):
        html = (ROOT / "web/school.html").read_text("utf8")
        self.assertIn('<link rel="icon" href="/ui/bit-stack.svg"', html)
        api = (ROOT / "production_api.py").read_text("utf8")
        self.assertIn("'bit-stack.svg':'image/svg+xml'", api)
        self.assertTrue((ROOT / "web/school-ui/bit-stack.svg").exists())

    def test_theme_color_matches_canvas(self):
        html = (ROOT / "web/school.html").read_text("utf8")
        self.assertIn('<meta name="theme-color" content="#f5f7fb">', html)
        workspace = (ROOT / "web/school-ui/workspace.css").read_text("utf8")
        self.assertIn("--canvas:#f5f7fb", workspace)


class PlaceholderContrastTests(unittest.TestCase):
    def test_school_placeholders_meet_aa(self):
        checked = 0
        for css in sorted((ROOT / "web/school-ui").glob("*.css")):
            if css.name == "tabler.min.css":
                continue
            for rule in re.finditer(r"::placeholder\s*\{([^}]*)\}",
                                    css.read_text("utf8")):
                colour = re.search(r"color\s*:\s*#([0-9a-fA-F]{6})\b",
                                   rule.group(1))
                if not colour:
                    continue
                checked += 1
                ratio = contrast_vs_white(colour.group(1))
                self.assertGreaterEqual(
                    ratio, 4.5,
                    f"{css.name}: placeholder #{colour.group(1)} is "
                    f"{ratio:.2f}:1 on white")
        self.assertGreater(checked, 0)


class UnusedImportTests(unittest.TestCase):
    def test_no_dead_top_level_imports(self):
        offenders = []
        for path in sorted(ROOT.glob("*.py")) + sorted(
                (ROOT / "scripts").glob("*.py")):
            source = path.read_text("utf8")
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
            used |= {n.attr for n in ast.walk(tree)
                     if isinstance(n, ast.Attribute)}
            rel = path.relative_to(ROOT).as_posix()
            for name, line in imported.items():
                if name in used or source.count(name) > 1:
                    continue
                if (rel, name) in RE_EXPORTS:
                    continue
                offenders.append(f"{rel}:{line} imports unused {name}")
        self.assertEqual(offenders, [])


if __name__ == "__main__":
    unittest.main()
