"""The GitHub Pages release is the guest practice site at any project path."""
from base64 import b64encode
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from urllib.parse import urljoin, urlsplit

from scripts import build_pages


class References(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []
        self.policies = []

    def handle_starttag(self, tag, attrs):
        self.urls.extend(value for key, value in attrs if key in {"href", "src", "action"})
        fields = dict(attrs)
        if tag == "meta" and fields.get("http-equiv") == "Content-Security-Policy":
            self.policies.append(fields["content"])


class Pages(unittest.TestCase):
    def test_public_site_is_portable_and_preserves_csp(self):
        with TemporaryDirectory() as tmp:
            out = Path(tmp) / "pages"
            self.assertEqual(build_pages.build(out), out / "index.html")
            files = {p.name for p in out.iterdir()}
            self.assertEqual(files, {
                ".nojekyll", "index.html", "notes.html", "park-sample.html", "study.css", "study.js",
                "recall.js", "bank.json", "choice-checks.json", "meadow.svg", "cards.svg", "sprout.svg", "bit-stack.svg",
                "chapter-flag.svg", "summit.svg", "coast.svg", "grove.svg", "starlight.svg",
                "python-editor.js", "pyright-1403.js", "python-runner.html", "python-0295.bin", "python-notices.txt", "jenny-jia.webp",
            })
            self.assertTrue(all(p.is_file() and not p.is_symlink() for p in out.iterdir()))
            self.assertEqual((out / ".nojekyll").read_bytes(), b"")
            bank = json.loads((out / "bank.json").read_bytes())
            self.assertEqual(bank, build_pages.build_vercel.bank())
            self.assertEqual(len(bank["topics"]), 6)

            for name in ("index.html", "notes.html", "park-sample.html"):
                page = (out / name).read_text("utf-8")
                parser = References()
                parser.feed(page)
                self.assertEqual(len(parser.policies), 1)
                policy = parser.policies[0]
                self.assertIn("base-uri 'none'", policy)
                self.assertIn("form-action 'none'", policy)
                self.assertNotIn("Class sign in", page)
                self.assertIn("./" if name == "index.html" else "./#today", parser.urls)
                if name == "park-sample.html":
                    code = page.split("<script>", 1)[1].split("</script>", 1)[0]
                    digest = b64encode(sha256(code.encode()).digest()).decode("ascii")
                    self.assertIn(f"script-src 'sha256-{digest}'", policy)
                    self.assertIn("connect-src blob:;", policy)
                    self.assertIn("default-src 'none'", policy)
                    self.assertIn('location.pathname.endsWith("/park-sample.html")', code)
                    self.assertNotIn("Everyone in this class can see it.", page)
                else:
                    self.assertIn("./park-sample.html?example=1", parser.urls)
                if name == "index.html":
                    self.assertIn("connect-src 'self'", policy)
                    self.assertIn("./notes.html", parser.urls)
                for prefix in ("/", "/cs-learning-platform/", "/review/a/project/"):
                    base = "https://guest.invalid" + prefix
                    for ref in parser.urls:
                        url = urlsplit(urljoin(base + name, ref))
                        self.assertEqual(url.netloc, "guest.invalid")
                        self.assertTrue(url.path.startswith(prefix), (name, ref))
                        self.assertIn(url.path[len(prefix):] or "index.html", files)

            script = (out / "study.js").read_text("utf-8")
            version = sha256(b"\0".join(
                (out / name).read_bytes() if name != "study.js" else
                build_pages.build_vercel._file("deploy/vercel/study.js")
                for name in ("study.js", "study.css", "recall.js", "bank.json")
            )).hexdigest()[:12]
            for name in ("study.css", "recall.js", "study.js"):
                self.assertIn(f'"./{name}?v={version}"', (out / "index.html").read_text("utf-8"))
            self.assertIn(f"fetch('./bank.json?v={version}'", script)
            self.assertIn("'./'+file+'.svg'", script)
            self.assertIn("new URL('./',location.href).pathname", script)
            self.assertNotIn("/v1/", script)

    def test_optional_checks_keep_their_original_answers_and_static_cache_identity(self):
        with TemporaryDirectory() as tmp:
            out = Path(tmp) / "site"
            build_pages.build(out)
            script = (out / "recall.js").read_text("utf-8")
            raw = (out / "choice-checks.json").read_bytes()
            rows = json.loads(raw)
            self.assertIn("sha256-" + b64encode(sha256(raw).digest()).decode(), script)
            self.assertIn("./choice-checks.json?v=" + sha256(raw).hexdigest()[:12], script)
            self.assertNotIn("choice-checks.json", (out / "index.html").read_text("utf-8"))
            original = build_pages.build_vercel.public_topics()
            refs = build_pages.build_vercel.public_topics()
            self.assertEqual(build_pages.build_vercel.split_checks(refs), raw)
            self.assertIn(json.dumps(refs, ensure_ascii=False, separators=(",", ":")), script)
            for topic in refs:
                for skill in topic["skills"]:
                    for item in skill["items"]:
                        check = rows[item["check"]["ref"]].copy()
                        if check.pop("listing", False):
                            self.assertIn("\n", check["prompt"])
                        item["check"] = check
            self.assertEqual(refs, original)
            with self.assertRaises(ValueError):
                build_pages.build_vercel.inline_checks(script, b"[]")

    def test_output_cannot_overwrite_files_or_publish_the_checkout(self):
        with TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                build_pages.build(tmp)
            self.assertFalse(list(Path(tmp).iterdir()))
        with self.assertRaises(ValueError):
            build_pages.build(build_pages.ROOT / "_pages")


if __name__ == "__main__":
    unittest.main()
