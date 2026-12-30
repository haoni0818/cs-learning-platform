"""The static guest bundle contains only authored practice and fixed assets."""
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import unittest

import daily_items
from scripts import build_vercel as site


class PublicStudy(unittest.TestCase):
    def test_storage_and_raw_bitmap_variants_keep_the_requested_units(self):
        units = site._examples(site.TOPICS[0][0], 0)
        self.assertTrue(all("more bytes" in q.prompt for q in units[:9]))
        for q, size in zip(units[9:], (8192, 5120, 6144, 9216, 2048, 3072, 7168, 10240), strict=True):
            self.assertIn(f"{size} bytes", q.prompt)
            self.assertEqual((q.unit, q._notation), ("KiB", "denary"))
            self.assertEqual(int(q.answer) * 1024, size)
            self.assertIn("1024", q.hint)
            self.assertIn(f"{size} ÷ 1024 = {q.answer} KiB", q.explanation)

        images = site._examples(site.TOPICS[3][0], 2)
        self.assertTrue(all("header" in q.prompt for q in images[:16]))
        for i, q in enumerate(images[16:], 16):
            with self.subTest(index=i):
                width, height, depth = map(int, re.findall(r"\d+", q.prompt))
                bits = width * height * depth
                unit = "bits" if i < 20 or 24 <= i < 28 else "bytes"
                self.assertEqual((width, bits % 8), (8, 0))
                self.assertEqual((q.unit, q._notation), (unit, "denary"))
                self.assertIn(f"pixel data in {unit}. Ignore metadata, padding and compression.", q.prompt)
                self.assertNotIn("header", q.hint + q.explanation)
                self.assertIn(f"{bits} bits", q.explanation)
                self.assertTrue(daily_items.check(q, str(bits if unit == "bits" else bits // 8)))
        self.assertEqual([int(q.answer) for q in images[16:]],
                         [64, 96, 192, 240, 12, 16, 18, 28, 80, 112, 256, 288, 20, 42, 22, 36])

    def test_twelve_bit_variants_have_the_right_direction_width_and_sign(self):
        # Read the printed operands independently of the generators.
        for skill, values in (
            (1, [273, 516, 1056, 2060, 321, 640, 1032, 2050]),
            (2, [0xC25, 0x09D, 0x4E0, 0xA6F, 0x0F2, 0xB04, 0x71C, 0xD58]),
            (3, [307, 452, 806, 920, 207, 460, 809, 700, 608, 194, 750, 336, 405, 890, 601, 530]),
            (5, [-72, -136, -144, -260, -32, -65, -192, -513]),
            (6, [36, 288, 520, 1025, -11, -15, -42, -132, 80, 264, 576, 1040, -8, -25, -64, -129]),
        ):
            rows = site._examples(site.TOPICS[skill // 4][0], skill % 4)[16:]
            for index, (q, n) in enumerate(zip(rows, values, strict=True), start=16):
                with self.subTest(prompt=q.prompt):
                    self.assertNotIn("\n", q.hint)
                    self.assertTrue(daily_items.check(q, q.answer))
                    if skill == 2:
                        groups = re.findall(r"\b[01]{4}\b", q.prompt)
                        self.assertEqual(len(groups), 3)
                        self.assertEqual(int("".join(groups), 2), n)
                        self.assertEqual((q._notation, q.unit), ("hex", "3 hex digits"))
                        self.assertRegex(q.answer, r"^[A-F0-9]{3}$")
                        self.assertTrue(daily_items.check(q, f"{n:03x}"))
                        with self.assertRaises(ValueError):
                            daily_items.check(q, q.answer[-2:])
                        continue
                    if skill == 3 and (20 <= index < 24 or index >= 28):
                        self.assertIn("8421 binary coded decimal (BCD)", q.prompt)
                        self.assertIn(f"denary {n} in 12 bits", q.prompt)
                        self.assertIn("0", str(n))
                        self.assertEqual((q._notation, q.unit), ("binary", "12 bits"))
                        self.assertRegex(q.answer, r"^[01]{12}$")
                        self.assertEqual([int(g, 2) for g in re.findall(r".{4}", q.answer)], list(map(int, str(n))))
                        self.assertFalse(daily_items.check(q, f"{n:012b}"))
                        continue
                    if skill in (1, 5):
                        self.assertIn(f"denary {n} in ", q.prompt)
                        self.assertIn("unsigned 12-bit" if skill == 1 else "12-bit two's complement", q.prompt)
                        self.assertEqual((q._notation, q.unit), ("binary", "12 bits"))
                        self.assertRegex(q.answer, r"^[01]{12}$")
                        self.assertTrue(daily_items.check(q, " ".join(re.findall(r".{4}", q.answer))))
                        with self.assertRaises(ValueError):
                            daily_items.check(q, q.answer[-8:])
                        word = q.answer
                    else:
                        self.assertEqual((q._notation, q.unit), ("denary", "denary"))
                        self.assertEqual(q.answer, str(n))
                        groups = re.findall(r"\b[01]{4}\b", q.prompt)
                        self.assertEqual(len(groups), 3)
                        if skill == 3:
                            self.assertIn("8421 BCD", q.prompt)
                            self.assertEqual([int(g, 2) for g in groups], list(map(int, str(n))))
                            continue
                        self.assertIn("12-bit two’s complement", q.prompt)
                        word = "".join(groups)
                    # 12-bit place weights, including the sign position.
                    top = (2048 if skill == 1 else -2048) * int(word[0])
                    self.assertEqual(top + int(word[1:], 2), n)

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
            counts = [len(s["items"]) for t in data["topics"] for s in t["skills"]]
            self.assertEqual(counts, [17, 24, 24, 32, 16, 24, 32, 16] + [16] * 6 + [32, 16, 9] + [16] * 7)
            for topic in data["topics"]:
                self.assertEqual(set(topic), {"name", "skills", "cards"})
                self.assertEqual(len(topic["skills"]), 4)
                for card in topic["cards"]:
                    self.assertEqual(set(card), {"front", "back"})
                for skill in topic["skills"]:
                    self.assertEqual(set(skill), {"name", "items"})
                    items = skill["items"]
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
