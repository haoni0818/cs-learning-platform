"""Pure tests for scan_cache: WebP opt-in must be explicit and positive,
and any cache miss must leave the verified original PNG usable (None)."""
import tempfile
import unittest
from pathlib import Path

import scan_cache


class AcceptsWebp(unittest.TestCase):
    def test_explicit_positive_preference_opts_in(self):
        self.assertTrue(scan_cache.accepts_webp("image/webp"))
        self.assertTrue(scan_cache.accepts_webp("IMAGE/WEBP"))
        self.assertTrue(scan_cache.accepts_webp("image/png, image/webp;q=0.5"))
        self.assertTrue(scan_cache.accepts_webp("image/webp; q=1.000"))

    def test_wildcards_and_absence_do_not_opt_in(self):
        self.assertFalse(scan_cache.accepts_webp(""))
        self.assertFalse(scan_cache.accepts_webp("*/*"))
        self.assertFalse(scan_cache.accepts_webp("image/*"))
        self.assertFalse(scan_cache.accepts_webp("image/png, image/jpeg"))

    def test_zero_or_malformed_quality_never_opts_in(self):
        self.assertFalse(scan_cache.accepts_webp("image/webp;q=0"))
        self.assertFalse(scan_cache.accepts_webp("image/webp;q=0.000"))
        self.assertFalse(scan_cache.accepts_webp("image/webp;q=abc"))
        self.assertFalse(scan_cache.accepts_webp("image/webp;level=1"))
        # A refusal is not overridden by a later bare entry.
        self.assertFalse(scan_cache.accepts_webp("image/webp;q=0, image/webp"))


class ReadWebpMisses(unittest.TestCase):
    def test_no_catalog_is_a_miss(self):
        self.assertIsNone(scan_cache.read_webp(None, b"png"))
        self.assertIsNone(scan_cache.read_webp("", b"png"))

    def test_missing_catalog_or_cache_file_is_a_miss(self):
        with tempfile.TemporaryDirectory() as tmp:
            catalog = Path(tmp) / "catalog.sqlite3"
            self.assertIsNone(scan_cache.read_webp(str(catalog), b"png"))
            catalog.write_bytes(b"not a database")
            # No sibling .scans.sqlite3 cache exists yet.
            self.assertIsNone(scan_cache.read_webp(str(catalog), b"png"))

    def test_symlinked_cache_is_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            catalog = Path(tmp) / "catalog.sqlite3"
            catalog.write_bytes(b"x")
            target = Path(tmp) / "elsewhere.sqlite3"
            target.write_bytes(b"x")
            try:
                (Path(tmp) / "catalog.scans.sqlite3").symlink_to(target)
            except OSError:
                self.skipTest("symlinks unavailable")
            self.assertIsNone(scan_cache.read_webp(str(catalog), b"png"))


if __name__ == "__main__":
    unittest.main()
