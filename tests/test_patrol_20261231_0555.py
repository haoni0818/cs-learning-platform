"""Patrol 2026-12-31 05:55 (Python): corrupt stored data degrades instead
of crashing (question_bank detail/summary/publication, drafts payload type,
activity deadline inf/NaN, retention schedule, mastery build_map,
adaptive_teaching decided/max_marks, study_planner deadline/outcome,
tool_agent deep context, agent_runtime payload_units), cleanup failures do
not mask the original error/result, and operator init files are read with a
bound. No rule/privacy/switch changes."""
import math
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]


class QuestionBankTests(unittest.TestCase):
    def _row(self, **kw):
        row = {"id": "9618_s25_11_q1", "topic": "t", "paper": 1, "max_marks": 5,
               "task_type": "x", "task_types": "[]", "practice_ready": 1,
               "provenance": "{}", "prompt": "p", "topic_review_state": "ok",
               "source_tasks": "[]", "rubric": "r"}
        row.update(kw)
        return row

    def test_detail_corrupt_provenance_and_source_tasks_degrade(self):
        import question_bank
        detail = question_bank.Catalog._detail(
            self._row(provenance="{broken", source_tasks=123), False)
        self.assertEqual(detail["provenance"], {})
        self.assertEqual(detail["source_tasks"], [])
        detail = question_bank.Catalog._detail(
            self._row(provenance="[]", source_tasks='{"a": 1}'), False)
        self.assertEqual(detail["provenance"], {})
        self.assertEqual(detail["source_tasks"], [])

    def test_publication_corrupt_provenance_fails_closed_cleanly(self):
        import question_bank
        for bad in ("{broken", "[]", 123, None):
            with self.assertRaises(ValueError):
                question_bank.Catalog._publication(
                    self._row(provenance=bad, practice_ready=0), b"png")

    def test_summary_corrupt_raises_value_error(self):
        import sqlite3
        import question_bank
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "bank.db"
            conn = sqlite3.connect(path)
            conn.execute("CREATE TABLE metadata(key TEXT, value TEXT)")
            conn.execute("INSERT INTO metadata VALUES('summary', ?)", ("{broken",))
            conn.commit(); conn.close()
            with self.assertRaises(ValueError):
                question_bank.Catalog(path).summary()
            conn = sqlite3.connect(path)
            conn.execute("UPDATE metadata SET value='[]'")
            conn.commit(); conn.close()
            with self.assertRaises(ValueError):
                question_bank.Catalog(path).summary()


class DraftsTests(unittest.TestCase):
    def test_non_text_payload_skipped_not_crash(self):
        from platform_core import init, db
        import drafts
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "demo.db"
            init(path, ROOT / "demo_questions.json", ROOT / "taxonomy_demo.json")
            with db(path) as c:
                qid = c.execute("SELECT id FROM questions LIMIT 1").fetchone()[0]
                c.execute("INSERT INTO answer_drafts VALUES(?,?,?,?,?,?)",
                          ("student-a", "", qid, 123, 1, 0))
            self.assertEqual(drafts.get(path, "student-a"), {})


class ActivityDeadlineTests(unittest.TestCase):
    def test_inf_nan_deadline_is_none(self):
        import activity
        for started, duration in [(1, math.inf), (math.inf, 60),
                                  (float("nan"), 60), (1, float("nan")),
                                  (1e308, 1e308)]:
            self.assertIsNone(activity.deadline(
                {"started": started, "duration_seconds": duration}))
        self.assertEqual(activity.deadline(
            {"started": 100, "duration_seconds": 60}), 160)


class RetentionTests(unittest.TestCase):
    def _event(self, variant, created, ratio=1.0):
        return {"attempt_id": variant + str(created), "variant_id": variant,
                "type_id": "binary", "created": created, "ratio": ratio,
                "independent": True}

    def test_corrupt_events_skipped(self):
        from retention import schedule, DAY
        ok = self._event("a", DAY)
        # A NaN-timestamp pass must not count as the second variant.
        result = schedule([self._event("b", float("nan")), ok], 5 * DAY)
        self.assertEqual(result["stage"], -1)
        # Mixed-type created / string ratio must not crash the sort.
        result = schedule([self._event("b", "x"), self._event("c", 2 * DAY, "high"),
                           ok, self._event("d", 2 * DAY)], 5 * DAY)
        self.assertEqual(result["stage"], 0)


class MasteryTests(unittest.TestCase):
    def test_build_map_corrupt_attempts_degrade(self):
        import mastery
        topics = [{"id": "t1", "title": "T"}]
        types = [{"id": "k1", "topic_id": "t1", "title": "K"}]
        questions = [{"id": "q1", "type_id": "k1", "variant_id": "v1", "max_marks": 0},
                     {"id": "q2", "type_id": "k1", "variant_id": "v2", "max_marks": "abc"},
                     {"id": "q3", "type_id": "k1", "variant_id": "v3", "max_marks": 10}]
        attempts = [
            {"id": "a1", "question_id": "missing", "created": 3, "score": 5},
            {"id": "a2", "question_id": "q1", "created": 2, "score": 5},
            {"id": "a3", "question_id": "q2", "created": "soon", "score": 5},
            {"id": "a4", "question_id": "q3", "created": 1, "score": float("nan")},
        ]
        result = mastery.build_map(topics, types, questions, attempts)
        self.assertEqual(result[0]["types"][0]["state"], "not_assessed")
        self.assertEqual(result[0]["types"][0]["reviewed_variants"], 0)


class AdaptiveTeachingTests(unittest.TestCase):
    def _episode(self, **kw):
        e = {"current_updated": 10, "baseline_updated": 10, "teacher_confirmed": 1,
             "pre_score": 1, "pre_max": 10, "started": 100, "decision": "confirmed",
             "decided": None, "learner": "s", "type_id": "k", "variant_id": "v1"}
        e.update(kw)
        return e

    def test_outcome_corrupt_numbers_degrade(self):
        import adaptive_teaching
        # decided NULL must not crash; no follow-up row -> missing/open path.
        conn = mock.Mock()
        conn.execute.return_value.fetchone.return_value = None
        with mock.patch("adaptive_teaching.eligible", return_value=True):
            result = adaptive_teaching._outcome(conn, self._episode(), 200)
            self.assertIn(result["status"], ("missing", "open"))
            for bad in ({"pre_max": 0}, {"pre_max": "abc"}, {"pre_score": float("nan")},
                        {"started": "soon"}, {"current_updated": None}):
                result = adaptive_teaching._outcome(conn, self._episode(**bad), 200)
                self.assertEqual(result["status"], "baseline_changed")


class StudyPlannerTests(unittest.TestCase):
    def test_outcome_corrupt_marks_below_target(self):
        import study_planner
        for row in ({"score": 5, "max_marks": 0}, {"score": "5", "max_marks": 10},
                    {"score": float("nan"), "max_marks": 10},
                    {"score": 5, "max_marks": "10"}):
            self.assertEqual(study_planner._outcome(row), "reviewed_below_target")

    def test_view_corrupt_deadline_expired_not_crash(self):
        import study_planner
        session = {"id": "s1", "goal": "balanced", "focus_type": None, "minutes": 15,
                   "created": 0, "deadline": math.inf, "ended": None,
                   "reason": None, "policy": "p"}
        with mock.patch.object(study_planner, "_session", return_value=session), \
                mock.patch.object(study_planner, "_steps", return_value=[]):
            view = study_planner._view(mock.Mock(), "student-a", 1000)
        self.assertEqual(view["state"], "expired")
        self.assertEqual(view["remaining_seconds"], 0)


class ToolAgentTests(unittest.TestCase):
    def test_deep_or_non_dict_context_degrades(self):
        import tool_agent
        deep = cur = {}
        for _ in range(5000):
            nxt = {}
            cur["x"] = nxt
            cur = nxt
        tools = tool_agent.ToolSet({"learning_evidence": {
            "question_types": [{"type_id": deep}]}})
        self.assertEqual(tools.rows, [])
        tools = tool_agent.ToolSet([])
        self.assertEqual(tools.rows, [])
        self.assertIsNone(tools.next)


class AgentRuntimeTests(unittest.TestCase):
    def test_payload_units_malformed_over_budget(self):
        import agent_runtime
        self.assertGreater(agent_runtime.payload_units([], "live"), 10**9)
        self.assertGreater(agent_runtime.payload_units(
            {"max_output_tokens": "5"}, "text"), 10**9)
        self.assertGreater(agent_runtime.payload_units(
            {"max_output_tokens": float("nan")}, "text"), 10**9)
        self.assertGreater(agent_runtime.payload_units(
            {"max_output_tokens": -1}, "text"), 10**9)
        self.assertEqual(agent_runtime.payload_units(
            {"max_output_tokens": 5}, "text"),
            agent_runtime.bytesize({"max_output_tokens": 5}) + 5)


class CleanupTests(unittest.TestCase):
    def test_identity_cleanup_failure_keeps_original_error(self):
        import identity
        with tempfile.TemporaryDirectory() as tmp:
            ident = identity.Identity(Path(tmp) / "root")
            with mock.patch("identity.init", side_effect=ValueError("init failed")), \
                    mock.patch.object(Path, "unlink", side_effect=OSError("busy")):
                with self.assertRaisesRegex(ValueError, "init failed"):
                    ident.create_class("class-a")

    def test_platform_core_close_failure_keeps_result(self):
        import platform_core
        real_connect = platform_core.sqlite3.connect

        class BadClose:
            def __init__(self, conn): self._conn = conn
            def __getattr__(self, name): return getattr(self._conn, name)
            def __enter__(self): return self._conn.__enter__()
            def __exit__(self, *args): return self._conn.__exit__(*args)
            def close(self): raise OSError("close failed")

        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "x.db"
            with mock.patch.object(platform_core.sqlite3, "connect",
                                   lambda *a, **k: BadClose(real_connect(*a, **k))):
                with platform_core.db(path) as c:
                    c.execute("CREATE TABLE t(x)")
            # Result survived and the table really committed.
            with platform_core.db(path) as c:
                self.assertIsNotNone(c.execute(
                    "SELECT name FROM sqlite_master WHERE name='t'").fetchone())


class BoundedInitReadTests(unittest.TestCase):
    def test_oversize_questions_and_taxonomy_rejected(self):
        from platform_core import init
        import mastery
        with tempfile.TemporaryDirectory() as tmp:
            big = Path(tmp) / "big.json"
            with open(big, "wb") as f:
                f.truncate(50_000_001)
            with self.assertRaises(ValueError):
                init(Path(tmp) / "a.db", big)
            with self.assertRaises(ValueError):
                mastery.load_catalog(mock.Mock(), big)


if __name__ == "__main__":
    unittest.main()
