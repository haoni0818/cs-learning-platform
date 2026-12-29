import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import school_assets


class SchoolAssets(unittest.TestCase):
    def test_collect_preserves_page_order(self):
        css, js = school_assets.collect()
        self.assertEqual(len(css), 45)
        self.assertEqual(len(js), 45)
        self.assertEqual(css[:3], ["/ui/tabler.min.css", "/ui/icons.css", "/ui/workspace.css"])
        self.assertEqual(js[:3], ["/school-catalog.js", "/ui/navigation.js", "/ui/review.js"])
        self.assertEqual(js[-2:], ["/school.js", "/ui/mobile-nav.js"])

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
