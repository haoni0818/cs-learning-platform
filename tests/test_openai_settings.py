"""Pure tests for openai_settings.api_key validation (synthetic values
only): a malformed or unreadable credential must read as "not
configured" (None), never as a usable key."""
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import openai_settings

VALID = "synthetic-test-value-0123456789"


def key_with_env(env):
    with mock.patch.dict(os.environ, env, clear=True):
        return openai_settings.api_key()


class ApiKeyValidation(unittest.TestCase):
    def test_valid_env_value_and_surrounding_whitespace(self):
        self.assertEqual(key_with_env({"OPENAI_API_KEY": VALID}), VALID)
        self.assertEqual(
            key_with_env({"OPENAI_API_KEY": f"  {VALID}\n"}), VALID)

    def test_unset_or_malformed_values_are_not_configured(self):
        self.assertIsNone(key_with_env({}))
        self.assertIsNone(key_with_env({"OPENAI_API_KEY": ""}))
        self.assertIsNone(key_with_env({"OPENAI_API_KEY": "short"}))
        self.assertIsNone(key_with_env(
            {"OPENAI_API_KEY": "has internal space in this value"}))
        self.assertIsNone(key_with_env(
            {"OPENAI_API_KEY": "non-ascii-key-value-0123456789é"}))
        self.assertIsNone(key_with_env({"OPENAI_API_KEY": "x" * 1025}))

    def test_key_file_fallback_and_missing_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "key.txt"
            path.write_text(f"{VALID}\n", encoding="utf-8-sig")
            self.assertEqual(
                key_with_env({"OPENAI_API_KEY_FILE": str(path)}), VALID)
            self.assertIsNone(key_with_env(
                {"OPENAI_API_KEY_FILE": str(Path(tmp) / "missing.txt")}))

    def test_env_value_takes_precedence_over_key_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "key.txt"
            path.write_text("file-value-0123456789abcdef\n", encoding="utf-8")
            self.assertEqual(key_with_env({
                "OPENAI_API_KEY": VALID,
                "OPENAI_API_KEY_FILE": str(path),
            }), VALID)


if __name__ == "__main__":
    unittest.main()
