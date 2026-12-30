"""Patrol 2026-12-30 16:55 regressions (pure guards, no student data)."""
import subprocess
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

ROOT = Path(__file__).resolve().parent.parent

try:
    import notes
except ModuleNotFoundError:  # fastapi absent in the bare patrol env
    notes = None


@unittest.skipIf(notes is None, "fastapi absent")
class NotesGuardTests(unittest.TestCase):
    def test_public_strips_cn_and_answer_at_every_level(self):
        data = {"chapter": 15, "sections": [{
            "number": 1, "cn": "section rationale", "answer": "section answer",
            "cards": [{"id": "c1", "answer": "a", "cn": "card rationale"}],
            "checks": [{"question": "q", "answer": "a", "cn": "check rationale"}],
        }]}
        out = notes.public(data)
        section = out["sections"][0]
        for row in (section, section["cards"][0], section["checks"][0]):
            self.assertNotIn("cn", row)
            self.assertNotIn("answer", row)
        # Original data is untouched for the reveal path.
        self.assertEqual(data["sections"][0]["cards"][0]["answer"], "a")

    def test_malformed_notes_data_does_not_crash(self):
        self.assertEqual(notes.public({"chapter": 1}), {"chapter": 1})
        self.assertEqual(notes.public({"sections": [{"number": 1}]}),
                         {"sections": [{"number": 1}]})
        self.assertIsNone(notes.answer_for({"chapter": 1}, "c1"))
        self.assertIsNone(notes.answer_for(
            {"sections": [{"number": 1, "cards": [{"id": "c1"}]}]}, "c1"))
        self.assertIsNone(notes.answer_for(
            {"sections": [{"cards": []}]}, "check-1-1"))


class CliArgumentTests(unittest.TestCase):
    def test_scripts_without_arguments_show_usage_not_traceback(self):
        for script in ("scripts/pack_python.py", "scripts/preview_desk.py"):
            result = subprocess.run(
                [sys.executable, str(ROOT / script)],
                capture_output=True, text=True, timeout=60)
            self.assertNotEqual(result.returncode, 0, script)
            self.assertIn("Usage:", result.stderr, script)
            self.assertNotIn("Traceback", result.stderr, script)


if __name__ == "__main__":
    unittest.main()
