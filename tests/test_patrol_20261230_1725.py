"""Patrol 2026-12-30 17:25 regressions (pure guards, no student data)."""
import ast
import asyncio
import os
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import migration
import school_assets

ROOT = Path(__file__).resolve().parent.parent


class CacheControlTests(unittest.TestCase):
    """The middleware must not cancel the immutable bundle policy."""

    def _middleware(self, response_headers):
        tree = ast.parse((ROOT / "production_api.py").read_text(encoding="utf8"))
        node = next(n for n in tree.body
                    if isinstance(n, ast.ClassDef) and n.name == "RequestLimits")
        namespace = {"asyncio": asyncio, "JSONResponse": object}
        exec(compile(ast.Module(body=[node], type_ignores=[]),
                     "production_api.py", "exec"), namespace)

        async def app(scope, receive, send):
            await send({"type": "http.response.start", "status": 200,
                        "headers": list(response_headers)})
            await send({"type": "http.response.body", "body": b""})

        sent = []

        async def send(event):
            sent.append(event)

        async def receive():
            return {"type": "http.request", "body": b"", "more_body": False}

        scope = {"type": "http", "method": "GET", "path": "/ui/bundle.x.js"}
        asyncio.run(namespace["RequestLimits"](app)(scope, receive, send))
        return sent[0]["headers"]

    def test_immutable_policy_is_kept(self):
        headers = self._middleware(
            [(b"cache-control", b"public, max-age=31536000, immutable")])
        cache = [v for k, v in headers if k.lower() == b"cache-control"]
        self.assertEqual(cache, [b"public, max-age=31536000, immutable"])
        self.assertIn((b"x-content-type-options", b"nosniff"), headers)

    def test_no_store_is_the_default(self):
        headers = self._middleware([(b"content-type", b"text/html")])
        cache = [v for k, v in headers if k.lower() == b"cache-control"]
        self.assertEqual(cache, [b"no-store"])


class MigrationGuardTests(unittest.TestCase):
    def test_negative_user_version_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "class.db")
            conn = sqlite3.connect(path)
            conn.execute("PRAGMA user_version=-3")
            conn.commit()
            conn.close()
            with self.assertRaises(ValueError):
                migration.upgrade(path)


class SchoolAssetsGuardTests(unittest.TestCase):
    def test_template_without_head_raises_instead_of_dropping_bundles(self):
        html = ('<html><link rel="stylesheet" href="/a.css">'
                '<script src="/b.js" defer></script><body>hi</body></html>')
        with mock.patch.dict(os.environ):
            os.environ.pop("CS_SCHOOL_ASSETS", None)
            with self.assertRaises(ValueError):
                school_assets.render(html)


if __name__ == "__main__":
    unittest.main()
