"""Patrol 2026-12-31 07:25 (Python): session-cap concurrency lock, backup
publish race, corrupt format/marks/preference/roster/goal rows degrade
instead of crashing or blocking, bounded seeds/history reads, non-finite
clock guards, and JSON output that survives BLOB/surrogate/deep values.
No rule/privacy/switch changes; unbounded teacher/activity/attempt lists are
presentation scope and were left alone."""
import asyncio
import json
import math
import sys
import tempfile
import time
import types
import unittest
from pathlib import Path
from types import SimpleNamespace

from platform_core import db, init, review, submit

ROOT = Path(__file__).resolve().parents[1]


class Patrol0725Tests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "test.db"
        init(self.path, ROOT / "demo_questions.json", ROOT / "taxonomy_demo.json")

    def corrupt(self, sql, args=()):
        with db(self.path) as c:
            c.execute(sql, args)

    def test_session_issue_locks_before_prune_and_insert(self):
        # student_accounts needs asyncpg/fastapi/pydantic, absent here; stub
        # just enough to import it and drive issue() with a recording db.
        saved = {name: sys.modules.get(name)
                 for name in ("asyncpg", "fastapi", "pydantic", "student_accounts")}
        asyncpg = types.ModuleType("asyncpg")
        asyncpg.UniqueViolationError = type("UniqueViolationError", (Exception,), {})
        fastapi = types.ModuleType("fastapi")

        class HTTPException(Exception):
            def __init__(self, status, detail=None, headers=None):
                super().__init__(detail)
                self.status_code = status

        class APIRouter:
            def post(self, *a, **k):
                return lambda fn: fn

        fastapi.APIRouter = APIRouter
        fastapi.Depends = lambda fn=None: fn
        fastapi.HTTPException = HTTPException
        fastapi.Request = object
        fastapi.Response = object
        pydantic = types.ModuleType("pydantic")
        pydantic.BaseModel = object
        pydantic.ConfigDict = lambda **kw: kw
        pydantic.Field = lambda *a, **kw: None
        sys.modules.update(asyncpg=asyncpg, fastapi=fastapi, pydantic=pydantic)
        sys.modules.pop("student_accounts", None)
        try:
            import student_accounts
            calls = []

            class FakeDB:
                async def execute(self, sql, *args):
                    calls.append((sql, args))

            request = SimpleNamespace(cookies={},
                                      url=SimpleNamespace(hostname="localhost"))
            response = SimpleNamespace(set_cookie=lambda *a, **kw: None)
            result = asyncio.run(student_accounts.issue(
                FakeDB(), request, response, "tenant-1", "learner-1"))
            self.assertEqual(result["role"], "student")
            # The per-account advisory lock must come first, so concurrent
            # logins cannot each prune to four and then insert past the cap.
            self.assertIn("pg_advisory_xact_lock", calls[0][0])
            self.assertEqual(calls[0][1], ("tenant-1/learner-1",))
            self.assertIn("DELETE FROM school_login_sessions", calls[1][0])
            self.assertIn("INSERT INTO school_login_sessions", calls[2][0])
        finally:
            for name, module in saved.items():
                if module is None:
                    sys.modules.pop(name, None)
                else:
                    sys.modules[name] = module

    def test_backup_publish_never_replaces_existing_destination(self):
        import backup
        stage = Path(self.tmp.name) / "stage"
        stage.mkdir()
        (stage / "manifest.json").write_text("{}", encoding="utf-8")
        dest = Path(self.tmp.name) / "dest"
        dest.mkdir()  # an empty dir appearing mid-backup must survive
        with self.assertRaises(ValueError):
            backup._publish(stage, dest)
        self.assertTrue(dest.is_dir())
        self.assertEqual(list(dest.iterdir()), [])
        self.assertTrue((stage / "manifest.json").exists())
        fresh = Path(self.tmp.name) / "fresh"
        backup._publish(stage, fresh)
        self.assertTrue((fresh / "manifest.json").exists())

    def test_backup_snapshot_restore_roundtrip(self):
        import backup
        from identity import Identity
        store = Path(self.tmp.name) / "store"
        ident = Identity(store)
        ident.create_class("class-a", ROOT / "demo_questions.json",
                           ROOT / "taxonomy_demo.json")
        snap = Path(self.tmp.name) / "snap"
        backup.snapshot(store, snap)
        restored = Path(self.tmp.name) / "restored"
        self.assertEqual(backup.restore(snap, restored)["restored_classes"], 1)
        self.assertTrue((restored / "identity.db").exists())

    def test_platform_core_corrupt_format_marks_and_blob_answer(self):
        from platform_core import BaselineAssessor, process_one
        a = submit(self.path, "student-a", "demo-d1", "wrong")
        self.corrupt("INSERT INTO answer_formats VALUES('demo-d1','not json')")
        # Corrupt stored format: clean error on submit, job still completes
        # as teacher-review abstention instead of retrying into failure.
        with self.assertRaisesRegex(ValueError, "Invalid stored answer format"):
            submit(self.path, "student-b", "demo-d1", "10")
        self.assertTrue(process_one(self.path))
        with db(self.path) as c:
            job = dict(c.execute(
                "SELECT state,result FROM jobs WHERE attempt_id=?", (a,)).fetchone())
        self.assertEqual(job["state"], "complete")
        self.assertIsNone(json.loads(job["result"])["suggested_score"])
        assessor = BaselineAssessor()
        for record in ({"answer": b"10", "accepted": '["10"]', "max_marks": 1},
                       {"answer": "10", "accepted": '["10"]', "max_marks": "x"}):
            self.assertIsNone(assessor.assess(record)["suggested_score"])
        self.corrupt("UPDATE questions SET max_marks='x' WHERE id='demo-d1'")
        with self.assertRaises(ValueError):
            review(self.path, a, 1, "ok")

    def test_retention_corrupt_events_and_clock(self):
        from retention import daily_progress, schedule
        ok = {"independent": True, "ratio": 1.0, "created": 0,
              "type_id": "t", "variant_id": "v"}
        corrupt = [dict(ok, ratio="high"), dict(ok, ratio=math.inf),
                   dict(ok, created=True), dict(ok, variant_id=["v"]),
                   {"independent": True}, None, "junk"]
        self.assertEqual(daily_progress(corrupt, 0)["verified_today"], 0)
        self.assertEqual(schedule([{"created": 0, "ratio": 1.0,
                                    "variant_id": "v"}], 0)["stage"], -1)
        for bad_now in (math.inf, math.nan, "now", None):
            with self.assertRaises(ValueError):
                daily_progress([], bad_now)
            with self.assertRaises(ValueError):
                schedule([], bad_now)

    def test_identity_non_finite_clock(self):
        from identity import Identity
        ident = Identity(Path(self.tmp.name) / "store")
        ident.create_class("class-a", ROOT / "demo_questions.json",
                           ROOT / "taxonomy_demo.json")
        ident.add_account("student-a", "class-a", "student",
                          "correct horse battery")
        for bad_now in (math.inf, math.nan, "now"):
            self.assertIsNone(
                ident.login("student-a", "correct horse battery", now=bad_now))
        token = ident.login("student-a", "correct horse battery", now=1000.0)
        self.assertTrue(token)
        self.assertIsNone(ident.session(token, now=math.nan))
        self.assertIsNotNone(ident.session(token, now=1001.0))

    def test_teacher_knowledge_seeds_bounded_and_blob_answer(self):
        import teacher_knowledge as tk
        seed = tk.seeds()["binary-to-denary"]
        tk.publish(self.path, "binary-to-denary", seed, 0, "teacher")
        a = submit(self.path, "student-a", "demo-d1", "1010 is 10")
        review(self.path, a, 0, "no")
        self.corrupt("UPDATE attempts SET answer=? WHERE id=?", (b"\x00\x01", a))
        with self.assertRaises(ValueError):
            tk.annotate(self.path, a, seed["misconceptions"][0]["id"],
                        "10", 1, "teacher")
        with self.assertRaises(ValueError):
            tk.publish(self.path, ["x"], seed, 0, "teacher", seed_only=True)
        fake_root = Path(self.tmp.name) / "seeds"
        fake_root.mkdir()
        (fake_root / "knowledge_seeds.json").write_bytes(b" " * 1_000_001)
        old_root = tk.ROOT
        tk.ROOT = fake_root
        try:
            with self.assertRaisesRegex(ValueError, "Invalid knowledge seeds"):
                tk.seeds()
            (fake_root / "knowledge_seeds.json").write_text("{broken",
                                                            encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Invalid knowledge seeds"):
                tk.seeds()
        finally:
            tk.ROOT = old_root

    def test_json_safe_blob_surrogate_deep_and_keys(self):
        from server import _json_safe
        deep = []
        cursor = deep
        for _ in range(300):
            nxt = []
            cursor.append(nxt)
            cursor = nxt
        payload = {"blob": b"\x00", "text": "ok\ud800", b"key": 1,
                   "deep": deep, "inf": math.inf}
        encoded = json.dumps(_json_safe(payload), ensure_ascii=False,
                             allow_nan=False).encode("utf-8")
        decoded = json.loads(encoded)
        self.assertIsNone(decoded["blob"])
        self.assertTrue(decoded["text"].startswith("ok"))
        self.assertEqual(decoded["key"], 1)
        self.assertIsNone(decoded["inf"])

    def test_corrupt_preferences_degrade_to_defaults(self):
        import learning_memory
        self.corrupt("INSERT INTO learner_preferences VALUES(?,?,?,?,?)",
                     ("student-a", "bogus", 123, "english", 0))
        prefs = learning_memory.preferences(self.path, "student-a")
        self.assertEqual(prefs, {"explanation": "no_preference",
                                 "pace": "no_preference",
                                 "language": "english"})
        self.corrupt("UPDATE taxonomy_topics SET position='x'")
        plan = learning_memory.plan(self.path, "student-a")
        self.assertEqual(plan["preferences"], prefs)

    def test_tutor_history_bounded_and_turn_limit_counts(self):
        import tutor
        a = submit(self.path, "student-a", "demo-d1", "10")
        with db(self.path) as c:
            for i in range(205):
                c.execute("INSERT INTO tutor_turns VALUES(?,?,?,?,?)",
                          (a, i + 1, "q", "r", float(i)))
        turns = tutor.history(self.path, "student-a", a)
        self.assertEqual(len(turns), 200)
        self.assertEqual(turns[0]["seq"], 6)
        self.assertEqual(turns[-1]["seq"], 205)
        with db(self.path) as c:
            for i in range(12):
                c.execute("INSERT INTO question_tutor_turns VALUES(?,?,?,?,?,?)",
                          ("student-a", "demo-d1", i + 1, "q", "r", float(i)))
        with self.assertRaisesRegex(ValueError, "limit reached"):
            tutor.question_ask(self.path, "student-a", "demo-d1", "help?")

    def test_roster_string_dict_and_generator(self):
        import adaptive_teaching
        import study_planner
        from class_dashboard import overview
        self.assertEqual(
            overview(self.path, (x for x in ["student-a"]))["roster"],
            ["student-a"])
        for bad in ({"student-a": 1}, None, 42):
            with self.assertRaises(ValueError):
                overview(self.path, bad)
        with self.assertRaises(ValueError):
            adaptive_teaching.dashboard(self.path, "student-a")
        self.assertEqual(
            adaptive_teaching.dashboard(
                self.path, (x for x in ["student-a"]))["total"], 0)
        with self.assertRaises(ValueError):
            study_planner.class_summary(self.path, "student-a")
        self.assertEqual(
            study_planner.class_summary(self.path, [])["sessions"], {})

    def test_study_planner_clock_and_corrupt_goal(self):
        import study_planner
        for bad_now in (math.inf, math.nan, "now"):
            with self.assertRaises(ValueError):
                study_planner.view(self.path, "student-a", now=bad_now)
            with self.assertRaises(ValueError):
                study_planner.start(self.path, "student-a", 5, "balanced",
                                    now=bad_now)
        view = study_planner.start(self.path, "student-a", 5, "balanced",
                                   now=1000.0)
        self.assertEqual(view["state"], "active")
        self.corrupt("UPDATE study_sessions SET goal='bogus'")
        result = study_planner.advance(
            self.path, "student-a", view["session"]["id"],
            view["current"]["id"], "skip", now=1010.0)
        self.assertEqual(result["state"], "finished")

    def test_mastery_blob_variant_and_id_degrade(self):
        import mastery
        out = mastery.build_map(
            [{"id": "t1", "title": "T"}],
            [{"id": "k1", "topic_id": "t1", "title": "K"}],
            [{"id": "q1", "type_id": "k1", "variant_id": b"v1", "max_marks": 10},
             {"id": b"q2", "type_id": "k1", "variant_id": "v2", "max_marks": 10}],
            [{"id": "a1", "question_id": "q1", "created": 1, "score": 10}])
        json.dumps(out)  # must stay serializable
        row = out[0]["types"][0]
        self.assertEqual(row["available_variants"], 0)
        self.assertEqual(row["reviewed_variants"], 0)
        self.assertEqual(row["state"], "not_assessed")


if __name__ == "__main__":
    unittest.main()
