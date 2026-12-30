"""Local-only checks for the dedicated school bundle. No real credentials or network."""

import json
from pathlib import Path
import tempfile
import unittest

from scripts.build_school_origin import ASSETS, PROJECT, build


class SchoolBuildTest(unittest.TestCase):
    origin = "https://cs.school.example"

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.src = Path(temp.name) / "public"
        self.dest = self.src.parent / "school"
        self.src.mkdir()
        for asset in ASSETS:
            (self.src / asset).touch()
        client = """const project='PROJECT',key='MOCK';
const rest='https://firestore.googleapis.com/v1/'+documents;
const auth='https://identitytoolkit.googleapis.com/v1/accounts:';
const exchangeURL='https://securetoken.googleapis.com/v1/token?key='+key;
const projectOrigin='https://'+project+'.web.app';
const dedicated='https://learn9618.web.app';
const options={referrerPolicy:'no-referrer',signal:controller.signal,
        body:form};
""" + "const req=auth+'update?key='+key;\n" * 4
        self.key = "X" * 39
        (self.src / "cloud.js").write_text(client.replace("PROJECT", PROJECT).replace("MOCK", self.key),
                                            encoding="utf-8")
        page = """<meta content="connect-src https://firestore.googleapis.com; object-src 'none'">
<script src="./cloud.js?v=000000000000"></script>"""
        for name in ("index.html", "teacher.html"):
            (self.src / name).write_text(page, encoding="utf-8")

    def test_isolation(self):
        build(self.src, self.dest, self.origin)
        self.assertTrue((self.dest / "encoding.cjs").is_file())
        self.assertEqual(json.loads((self.dest / "config.json").read_text())["webKey"], self.key)
        self.assertEqual(set(p.name for p in (self.dest / "public").iterdir()), ASSETS)
        for asset in ("index.html", "teacher.html", "cloud.js"):
            content = (self.dest / "public" / asset).read_text()
            self.assertNotIn("googleapis.com", content)
            self.assertNotIn(self.key, content)
            if asset.endswith(".html"):
                self.assertIn("connect-src 'self'; object-src 'none'", content)
            else:
                self.assertIn("'/_school/token'", content)
                self.assertIn(self.origin, content)
        self.assertIn(self.key, (self.src / "cloud.js").read_text())
        with self.assertRaises(ValueError):
            build(self.src, self.dest, self.origin)

    def test_direct_class_build_omits_only_the_empty_pages_marker(self):
        marker = self.src / ".nojekyll"
        marker.write_text("unexpected")
        with self.assertRaises(ValueError):
            build(self.src, self.dest, self.origin)
        self.assertFalse(self.dest.exists())
        marker.write_bytes(b"")
        build(self.src, self.dest, self.origin)
        self.assertEqual({p.name for p in (self.dest / "public").iterdir()}, ASSETS)
        self.assertNotIn(marker.name, json.loads((self.dest / "config.json").read_text())["assets"])
        self.assertTrue(marker.is_file())

    def test_fail_closed(self):
        for origin in ("http://cs.school.example", "https://school.example/a", "https://a@other.example"):
            with self.assertRaises(ValueError):
                build(self.src, self.dest, origin)
        with self.assertRaises(ValueError):
            build(self.src, self.src / "private", self.origin)
        (self.src / "extra.txt").touch()
        with self.assertRaises(ValueError):
            build(self.src, self.dest, self.origin)
        self.assertFalse(self.dest.exists())


if __name__ == "__main__":
    unittest.main()
