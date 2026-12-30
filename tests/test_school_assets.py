import os
import re
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import school_assets


class SchoolAssets(unittest.TestCase):
    def test_bundled_css_preserves_notices_and_literal_comment_text(self):
        visible = (b"/*! attribution */\n/* MIT License */\n"
                   b'a::before{content:"line\\\n/* literal */\n"}\n'
                   b"b/**/c{color:red}\n")
        self.assertEqual(school_assets._compact_css(b"/* Notes for maintainers */\n" + visible),
                         b"\n" + visible)

    def test_collect_preserves_page_order(self):
        # Counts are derived from the page, not hard-coded: later work
        # legitimately adds assets (P0-4..P0-9 took this from 45/45 to
        # 47/50), and the contract is order + completeness, not a number.
        html = school_assets.PAGE.read_text("utf8")
        page_css = re.findall(r'<link rel="stylesheet" href="(/[^"]+\.css)">', html)
        page_js = re.findall(r'<script src="(/[^"]+\.js)" defer></script>', html)
        css, js = school_assets.collect()
        self.assertEqual(css, page_css)
        self.assertEqual(js, page_js)
        self.assertTrue(css and js)
        self.assertEqual(len(css), len(set(css)))
        self.assertEqual(len(js), len(set(js)))
        # Framework styles still load before the app styles that override them.
        self.assertEqual(css[:3], ["/ui/tabler.min.css", "/ui/icons.css", "/ui/workspace.css"])

    def test_bundle_concatenates_sources_in_order(self):
        css, js = school_assets.collect()
        for kind, urls in (("css", css), ("js", js)):
            name, data = school_assets.bundle(kind)
            self.assertRegex(name, rf"^bundle\.[a-f0-9]{{12}}\.{kind}$")
            markers = [data.index(b"/* " + url.encode() + b" */") for url in urls]
            self.assertEqual(markers, sorted(markers))

    def test_hash_changes_with_content(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "web" / "school-ui").mkdir(parents=True)
            (root / "web" / "school.html").write_text(
                '<link rel="stylesheet" href="/ui/a.css">\n'
                '<script src="/ui/a.js" defer></script>\n')
            (root / "web" / "school-ui" / "a.css").write_text("a{color:red}")
            (root / "web" / "school-ui" / "a.js").write_text("window.a=1;")
            first, _ = school_assets.bundle("css", root=root)
            (root / "web" / "school-ui" / "a.css").write_text("a{color:blue}")
            second, _ = school_assets.bundle("css", root=root)
            self.assertNotEqual(first, second)

    def test_render_replaces_all_asset_tags(self):
        school_assets._cache.clear()
        html = school_assets.render()
        self.assertEqual(html.count("/ui/bundle."), 2)
        self.assertEqual(html.count('rel="stylesheet"'), 1)
        self.assertEqual(html.count("<script"), 1)
        self.assertIn('defer></script>', html)

    def test_direct_mode_is_untouched(self):
        original = school_assets.PAGE.read_text("utf8")
        with mock.patch.dict(os.environ, {"CS_SCHOOL_ASSETS": "direct"}):
            self.assertEqual(school_assets.render(original), original)

    def test_lookup_only_serves_current_hash(self):
        school_assets._cache.clear()
        name, data = school_assets.bundle_cached("js")
        self.assertEqual(school_assets.lookup(name), data)
        self.assertIsNone(school_assets.lookup("bundle.000000000000.js"))
        self.assertIsNone(school_assets.lookup("../school.js"))


if __name__ == "__main__":
    unittest.main()
