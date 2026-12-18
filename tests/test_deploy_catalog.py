"""Resolve only Compose configuration with temporary paths. Never start an engine or service."""
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]


def compose_cli():
    explicit = os.environ.get("SCHOOL_TEST_COMPOSE")
    if explicit:
        return [explicit]
    binary = shutil.which("docker-compose")
    if binary:
        return [binary]
    docker = shutil.which("docker")
    if docker and subprocess.run([docker, "compose", "version"], capture_output=True, timeout=15).returncode == 0:
        return [docker, "compose"]
    return None


class CatalogDeploymentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.compose = compose_cli()
        if not cls.compose:
            raise unittest.SkipTest("Requires Compose or the SCHOOL_TEST_COMPOSE executable")

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.host = Path(temp.name).resolve()
        self.snapshot = self.host / "old snapshot.db"
        self.snapshot.write_bytes(b"synthetic single-file fixture")
        self.release = self.host / "full release"
        self.pages = self.release / "catalog.pages"
        self.pages.mkdir(parents=True)
        (self.release / "catalog.sqlite3").write_bytes(b"synthetic full fixture")
        (self.pages / "example.png").write_bytes(b"synthetic companion")
        (self.host / "empty.env").touch()

    def config(self, *, fail=False, **variables):
        keep = ("PATH", "SystemRoot", "WINDIR", "PATHEXT", "TMP", "TEMP", "COMSPEC")
        env = {k: os.environ[k] for k in keep if k in os.environ}
        env.update(COMPOSE_DISABLE_ENV_FILE="1", DOCKER_CONFIG=str(self.host),
                   SCHOOL_SECRET_DIR=str(self.host / "unused"), **variables)
        result = subprocess.run([*self.compose, "--env-file", str(self.host / "empty.env"),
                                 "-f", "deploy/compose.yaml", "-f", "deploy/compose.catalog.yaml",
                                 "config", "--format", "json"],
                                cwd=ROOT, env=env, text=True, encoding="utf8", capture_output=True, timeout=20)
        if fail:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("CATALOG_DIR", result.stderr)
            return
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)["services"]

    def check_mount(self, services, source, target):
        for role, expected in (("api", "school_api"), ("migrate", "school_owner"), ("worker","school_worker")):
            service = services[role]
            self.assertEqual(service["environment"]["DB_ROLE"], expected)
            self.assertEqual(service["environment"]["SCHOOL_CATALOG"], "/bank/catalog.sqlite3")
            mounts = [v for v in service["volumes"] if v["target"].startswith("/bank")]
            self.assertEqual(len(mounts), 1)
            volume = mounts[0]
            self.assertEqual(volume["type"], "bind")
            self.assertTrue(volume["read_only"])
            self.assertFalse(volume["bind"]["create_host_path"])
            self.assertEqual(Path(volume["source"]), source)
            self.assertEqual(volume["target"], target)
        for role in services.keys() - {"api", "migrate", "worker"}:
            self.assertNotIn("SCHOOL_CATALOG", services[role].get("environment", {}))
            self.assertFalse(any(v["target"].startswith("/bank") for v in services[role].get("volumes", [])))

    def test_full_release_includes_sibling_pages(self):
        services = self.config(CATALOG_DIR=str(self.release), CATALOG_FILE="")
        self.check_mount(services, self.release, "/bank")
        path = PurePosixPath(services["api"]["environment"]["SCHOOL_CATALOG"])
        for relative in (path, path.with_suffix(".pages") / "example.png"):
            self.assertTrue((self.release / relative.relative_to("/bank")).is_file())

    def test_legacy_file_preserves_target_and_takes_precedence(self):
        for opts in ({}, {"CATALOG_DIR": str(self.release)}):
            with self.subTest(options=opts):
                services = self.config(CATALOG_FILE=str(self.snapshot), **opts)
                self.check_mount(services, self.snapshot, "/bank/catalog.sqlite3")

    def test_missing_catalog_is_an_error(self):
        self.config(fail=True)
