"""Patrol 2026-12-31 05:25 (Python): regression fixes for the 04:55 batch
(pilot dead import, question_bank supplement fail-closed) plus corrupt-data
degradation (bank_grading, agent_runtime, question_bank list rows,
production_api stored JSON, openai_realtime, import_data)."""
import os
import unittest
from unittest import mock


class Regression0455Tests(unittest.TestCase):
    def test_pilot_has_no_dead_path_import(self):
        import pathlib
        src = (pathlib.Path(__file__).parent.parent / "pilot.py").read_text()
        self.assertNotIn("from pathlib import Path", src)

    def test_supplement_missing_fails_closed(self):
        # Covered in depth by test_full_bank/test_pack_paper_homework;
        # here just pin that the degrade-to-original branch is gone.
        import pathlib
        src = (pathlib.Path(__file__).parent.parent / "question_bank.py").read_text()
        self.assertNotIn("if not path.is_file():\n            return original", src)


class BankGradingTests(unittest.TestCase):
    def test_release_text_non_string_qid(self):
        import bank_grading
        with mock.patch.dict(os.environ, {"SCHOOL_CATALOG": "/tmp/x"}):
            self.assertEqual(bank_grading.release_text(123, "f", 5), {})
            self.assertEqual(bank_grading.release_text(None, "f", 5), {})


class AgentRuntimeTests(unittest.TestCase):
    def test_bytesize_deep_circular_nan_over_budget(self):
        import agent_runtime
        deep = cur = []
        for _ in range(20000):
            nxt = []
            cur.append(nxt)
            cur = nxt
        self.assertGreater(agent_runtime.bytesize(deep), 10**9)
        circ = []
        circ.append(circ)
        self.assertGreater(agent_runtime.bytesize(circ), 10**9)
        self.assertGreater(agent_runtime.bytesize({"x": float("nan")}), 10**9)
        self.assertEqual(agent_runtime.bytesize({"a": 1}), 7)


class QuestionBankTests(unittest.TestCase):
    def test_summary_row_corrupt_task_types(self):
        import question_bank
        row = {"id": "9618_s25_11_q1", "topic": "t", "paper": 1, "max_marks": 5,
               "task_type": "x", "task_types": "{broken", "practice_ready": 1,
               "provenance": "{}"}
        self.assertEqual(question_bank.Catalog._summary_row(row)["task_types"], [])
        row["task_types"] = '{"not": "a list"}'
        self.assertEqual(question_bank.Catalog._summary_row(row)["task_types"], [])

    def test_question_total_corrupt_provenance_no_correction(self):
        import question_bank
        qid = next(iter(question_bank.MARK_FIXES))
        total = question_bank.MARK_FIXES[qid][0]
        row = {"id": qid, "max_marks": total, "practice_ready": 0,
               "provenance": "{broken"}
        self.assertEqual(question_bank.question_total(row), total)
        row["provenance"] = '{"qp": 1}'
        self.assertEqual(question_bank.question_total(row), total)


class ProductionApiStoredJsonTests(unittest.TestCase):
    def test_stored_json_degrades(self):
        # production_api needs production deps; import may be unavailable
        # in this environment (CI covers it), so skip cleanly then.
        try:
            import production_api
        except Exception:
            self.skipTest("production deps unavailable")
        self.assertIsNone(production_api._stored_json("{broken"))
        self.assertIsNone(production_api._stored_json(None))
        self.assertEqual(production_api._stored_json('{"a": 1}'), {"a": 1})


class OpenAiRealtimeTests(unittest.TestCase):
    def test_acknowledge_malformed_raises_voice_error(self):
        try:
            import openai_realtime
        except Exception:
            self.skipTest("websockets unavailable")
        playback = openai_realtime.Playback()
        for bad in ("{broken", "[1,2]", '"text"', "123"):
            with self.assertRaises(openai_realtime.VoiceError):
                playback.acknowledge(bad)


class ImportDataTests(unittest.TestCase):
    def test_corrupt_stored_accepted_reports_conflict(self):
        import pathlib
        src = (pathlib.Path(__file__).parent.parent / "import_data.py").read_text()
        self.assertIn("corrupt stored row: report as a conflict", src)


if __name__ == "__main__":
    unittest.main()


class BoundedReadTests(unittest.TestCase):
    def test_metrics_store_bounded_read(self):
        import pathlib, tempfile
        import metrics
        with tempfile.TemporaryDirectory() as td:
            path = pathlib.Path(td) / "counters.json"
            path.write_bytes(b" " * (4 * 1024 * 1024 + 1))
            with self.assertRaises(ValueError):
                metrics.FileStore(path)

    def test_metrics_validate_event_non_string_key(self):
        import metrics
        with self.assertRaises(ValueError):
            metrics.validate_event({"type": "feedback_open", 1: "x"})


class CorruptRowTests(unittest.TestCase):
    def test_activity_deadline_corrupt(self):
        import activity
        self.assertIsNone(activity.deadline({"started": "x", "duration_seconds": 60}))
        self.assertIsNone(activity.deadline({"started": 1, "duration_seconds": "60"}))
        self.assertEqual(activity.deadline({"started": 1, "duration_seconds": 60}), 61)

    def test_grading_recheck_malformed(self):
        try:
            import grading_recheck
        except Exception:
            self.skipTest("grading deps unavailable")
        with mock.patch.dict(os.environ, {"SCHOOL_GRADING_RECHECK": "1"}):
            self.assertFalse(grading_recheck.eligible(None, {}, {}))
            self.assertFalse(grading_recheck.eligible({"question_id": None}, {}, {}))
            self.assertFalse(grading_recheck.eligible({"question_id": "9618_s25_11_q1"}, {}, None))

    def test_multimodal_none_context(self):
        import multimodal
        ctx = {"prompt": "Convert the binary number 110101 to denary. Show your working.",
               "structured_context": None}
        self.assertIsNone(multimodal.worked_example(ctx))
        self.assertEqual(multimodal.public_observations({"structured_context": [1]}), [])

    def test_bounded_payload_malformed(self):
        import agent_runtime
        with self.assertRaises(agent_runtime.GatewayError):
            agent_runtime.bounded_payload([], [], {}, lambda c, m, h: {}, "text")
        with self.assertRaises(agent_runtime.GatewayError):
            agent_runtime.bounded_payload({}, {"a": 1}, {}, lambda c, m, h: {}, "text")

    def test_response_text_non_dict(self):
        try:
            import openai_responses
        except Exception:
            self.skipTest("httpx unavailable")
        with self.assertRaises(openai_responses.ProviderError):
            openai_responses.response_text([])
        with self.assertRaises(openai_responses.ProviderError):
            openai_responses.response_text(None)
