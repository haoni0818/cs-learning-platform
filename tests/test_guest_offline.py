"""The offline handout must work without a web server or an asset directory."""
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import unittest

from scripts.build_guest_offline import build


class OfflineGuest(unittest.TestCase):
    def test_single_file_has_local_contents_and_exact_csp_hashes(self):
        with TemporaryDirectory() as tmp:
            path = build(Path(tmp) / "Chapter 1.html")
            self.assertEqual(list(path.parent.iterdir()), [path])
            html = path.read_text("utf-8")
            self.assertIn("connect-src 'none'", html)
            self.assertIn("window.ChoiceChecks=(rows=>", html)
            self.assertNotIn("choice-checks.json", html)
            self.assertNotIn("unsafe-inline", html)
            for tag in ("style", "script"):
                text, = re.findall(f"<{tag}>(.*?)</{tag}>", html, re.S)
                digest = b64encode(sha256(text.encode("utf-8")).digest()).decode("ascii")
                self.assertIn(f"{tag}-src 'sha256-{digest}'", html)
            bank = re.search(r'<script type="application/json" id="offline-bank">(.*?)</script>', html, re.S)
            self.assertEqual(len(json.loads(bank[1])["topics"]), 6)
            self.assertEqual(html.count("<article>"), 6)
            self.assertIn('href="#notes"', html)
            self.assertIn('rel="icon" href="data:image/svg+xml;base64,', html)
            for name in ("coast", "grove", "starlight"):
                self.assertIn(f'"{name}": "data:image/svg+xml;base64,', html)
            # The Class park nav link is removed; study.js keeps a harmless
            # querySelectorAll string naming it, which matches nothing here.
            self.assertNotIn('<a href="/park-sample.html?example=1">Class park</a>', html)
            self.assertNotIn("python-runner.html", html)
            self.assertNotIn("python-editor.js", html)
            self.assertNotIn("python-0295.bin", html)
            self.assertIn("data:image/webp;base64,", html)
            self.assertNotIn("./jenny-jia.webp", html)
            self.assertNotIn("window.PythonPractice=", html)
            self.assertNotIn("Class sign in", html)
            self.assertNotIn("Teacher sign in", html)
            self.assertNotIn("teacher.html", html)
            self.assertNotIn("<script src=", html)
            with self.assertRaises(ValueError):
                build(path)
