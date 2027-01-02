"""The static guest bundle contains only authored practice and fixed assets."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from scripts import build_vercel as site


class PublicStudy(unittest.TestCase):
    def test_park_link_works_from_source_and_is_omitted_from_notes_only_build(self):
        notes = site.preview.ROOT / "docs" / "study-sample.html"
        self.assertIn('href="class-park.html?example=1"', notes.read_text("utf-8"))
        self.assertTrue(notes.with_name("class-park.html").is_file())
        with TemporaryDirectory() as tmp:
            page = site.preview.build(Path(tmp) / "notes")
            self.assertNotIn("park.html", page.read_text("utf-8"))
            self.assertNotIn("park-sample.html", page.read_text("utf-8"))

    def test_public_files_and_practice(self):
        with TemporaryDirectory() as tmp:
            out = Path(tmp) / "guest"
            index = site.build(out)
            self.assertEqual({p.name for p in out.iterdir()}, {
                "index.html", "notes.html", "park-sample.html", "study.css", "recall.js", "study.js",
                "vercel.json", "bank.json", "choice-checks.json", "meadow.svg", "cards.svg", "sprout.svg",
                "bit-stack.svg", "chapter-flag.svg", "summit.svg", "coast.svg", "grove.svg", "starlight.svg",
                "python-editor.js", "pyright-1403.js", "python-runner.html", "python-0295.bin", "python-notices.txt", "jenny-jia.webp",
            })
            html = index.read_text("utf-8")
            self.assertNotIn("STUDENT_LOGIN", html)
            self.assertNotIn("Class sign in", html)
            self.assertIn("park-sample.html?example=1", (out / "notes.html").read_text("utf-8"))
            notes = (out / "notes.html").read_text("utf-8")
            self.assertEqual(notes.count('<article>'), 6)
            shifts = notes.split('id="shifts"', 1)[1].split('</aside>', 1)[0]
            self.assertLess(notes.index('Signed numbers'), notes.index('id="shifts"'))
            self.assertLess(notes.index('id="shifts"'), notes.index('Character encoding'))
            self.assertIn('4.3 Bit manipulation', shifts)
            self.assertIn('discard the two rightmost bits', shifts)
            self.assertIn('original sign bit', shifts)
            comparison = shifts.split('<dl>', 1)[1].split('</dl>', 1)[0]
            logical, arithmetic = comparison.split('<div>')[1:]
            self.assertIn('Logical right shift', logical)
            self.assertIn('<mark>00</mark>101100', logical)
            self.assertIn('Arithmetic right shift', arithmetic)
            self.assertIn('<mark>11</mark>101100', arithmetic)
            self.assertIn('cyclic shift', shifts)
            self.assertIn('0110000<mark>1</mark>', shifts)
            self.assertIn("script-src 'sha256-", (out / "park-sample.html").read_text("utf-8"))
            self.assertFalse(json.loads((out / "vercel.json").read_text("utf-8"))["cleanUrls"])
            data = json.loads((out / "bank.json").read_text("utf-8"))
            self.assertEqual(set(data), {"topics"})
            self.assertEqual([len(t["cards"]) for t in data["topics"]], [4, 4, 3, 5, 4, 4])
            for topic in data["topics"]:
                self.assertEqual(set(topic), {"name", "skills", "cards"})
                self.assertEqual(len(topic["skills"]), 4)
                for card in topic["cards"]:
                    self.assertEqual(set(card), {"front", "back"})
                for skill in topic["skills"]:
                    self.assertEqual(set(skill), {"name", "items"})
                    items = skill["items"]
                    self.assertTrue(1 <= len(items) <= 16)
                    self.assertEqual(len({q["prompt"] for q in items}), len(items))
                    for q in items:
                        self.assertEqual(set(q), {"prompt", "answer", "unit", "format", "hint", "explanation"})
                        self.assertIn(q["format"], {"binary", "hex", "denary", "letter"})
                        self.assertTrue(all(isinstance(v, str) and v for v in q.values()))
            with self.assertRaises(ValueError):
                site.build(out)

    def test_school_link_is_optional_and_only_accepts_a_domain(self):
        with TemporaryDirectory() as tmp:
            out = Path(tmp) / "linked"
            for bad in ("", "http://class.edu", "https://a:b@school.edu", "https://student@school.edu",
                        "https://class.edu:443", "https://class.edu/path", "https://class.edu?next=1",
                        "https://class.edu#x", 'https://class.edu" onclick="x', "https://127.0.0.1",
                        "https://-name.edu", "https://class..edu", "https://school.edu\n"):
                with self.subTest(bad=bad), self.assertRaises(ValueError):
                    site.build(out, bad)
            self.assertFalse(out.exists())
            index = site.build(out, "https://class.school.edu")
            self.assertIn('<a href="https://class.school.edu/?login=1" rel="noreferrer">Class sign in</a>',
                          index.read_text("utf-8"))
