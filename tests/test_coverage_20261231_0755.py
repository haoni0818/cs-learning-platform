"""Pure test reinforcement 2026-12-31 07:55 (tests only, no product change).

Boundary coverage for thinly tested pure helpers: teacher_lessons lookup
invariants, exam_privacy declaration screening edges, skill_progress
proof_chain / summary / reserved (the evidence rules behind delayed
verification), and impact_evidence early-return guards. All data synthetic.

exam_privacy / skill_progress / impact_evidence import the production web
stack (httpx / fastapi etc.), so those classes skip where the deps are
absent (local health-check machine) and run in CI, which installs
requirements-production.txt. teacher_lessons has no such dependency.
"""
import unittest
from datetime import date, datetime, timedelta, timezone
from unittest.mock import patch

import teacher_lessons
from teacher_lessons import lesson

try:
    import exam_privacy
    import impact_evidence
    import learning_links
    import skill_progress
    from openai_responses import SensitiveText
    from study_growth import LOCAL
    from study_map import family
except ImportError:  # production deps not installed on this machine
    exam_privacy = impact_evidence = skill_progress = None


class TeacherLessonsEdges(unittest.TestCase):
    def test_skill_must_be_a_plain_int(self):
        topic = next(iter(teacher_lessons._CHAPTER))
        for skill in (True, 1.0, "0", None, [0]):
            with self.subTest(skill=skill):
                self.assertIsNone(lesson(topic, skill))
        self.assertIsNotNone(lesson(topic, 0))

    def test_topic_key_is_exact_no_trimming_or_fallback(self):
        topic = next(iter(teacher_lessons._CHAPTER))
        for variant in (" " + topic, topic + " ", topic + "x", ""):
            with self.subTest(topic=variant):
                self.assertIsNone(lesson(variant, 0))

    def test_chapter_and_other_topics_do_not_cross_serve(self):
        chapter = next(iter(teacher_lessons._CHAPTER))
        other = next(iter(teacher_lessons._OTHER))
        self.assertIsNone(lesson(chapter, 4))
        for skill in range(4):
            self.assertIsNone(lesson(other, skill))
        self.assertIsNotNone(lesson(other, 4))

    def test_every_starter_prompt_and_solution_is_unique(self):
        rows = [s for group in teacher_lessons._CHAPTER.values() for s in group]
        rows += list(teacher_lessons._OTHER.values())
        self.assertEqual(len({s.prompt for s in rows}), len(rows))
        self.assertEqual(len({s.solution for s in rows}), len(rows))
        for s in rows:
            self.assertTrue(s.prompt.strip())
            self.assertTrue(s.solution.strip())

    def test_options_are_unique_and_solution_names_one_of_them(self):
        rows = [s for group in teacher_lessons._CHAPTER.values() for s in group]
        rows += list(teacher_lessons._OTHER.values())
        with_options = [s for s in rows if s.options]
        self.assertTrue(with_options)
        for s in with_options:
            self.assertGreaterEqual(len(s.options), 2)
            self.assertEqual(len(set(s.options)), len(s.options))
            self.assertTrue(any(s.solution.startswith(o) for o in s.options))

    def test_returned_row_is_a_fresh_copy(self):
        topic = next(iter(teacher_lessons._CHAPTER))
        # Find a starter with options to prove list isolation too.
        for key, group in teacher_lessons._CHAPTER.items():
            for skill, starter in enumerate(group):
                if starter.options:
                    topic, chosen = key, skill
                    break
            else:
                continue
            break
        row = lesson(topic, chosen)
        row["options"].append("mutated")
        row["prompt"] = "mutated"
        clean = lesson(topic, chosen)
        self.assertNotIn("mutated", clean["options"])
        self.assertNotEqual(clean["prompt"], "mutated")
        self.assertEqual(lesson(topic, chosen), clean)


@unittest.skipIf(exam_privacy is None, "production deps absent locally; CI runs this")
class ExamPrivacyEdges(unittest.TestCase):
    QUESTION = "9618_w21_22_q3"
    DECL = "DECLARE StudentID : STRING"

    def test_empty_and_whitespace_answers_pass_through(self):
        for text in ("", "   \n\t ", "\r\n"):
            with self.subTest(text=repr(text)):
                self.assertIs(exam_privacy.ensure_exam_answer(text, self.QUESTION), text)
                self.assertIs(exam_privacy.ensure_exam_answer(text, "other"), text)

    def test_declaration_at_eof_and_surrounded_by_blank_lines(self):
        for text in (self.DECL, self.DECL + ".", "\n\n" + self.DECL + "\n\n",
                     "    " + self.DECL, self.DECL + " \t", self.DECL + "\n" + self.DECL):
            with self.subTest(text=repr(text)):
                self.assertIs(exam_privacy.ensure_exam_answer(text, self.QUESTION), text)

    def test_declaration_must_be_its_own_line(self):
        for text in ("x " + self.DECL, self.DECL + ";", self.DECL + "\r" + self.DECL,
                     "\x0c" + self.DECL):
            with self.subTest(text=repr(text)), self.assertRaises(SensitiveText):
                exam_privacy.ensure_exam_answer(text, self.QUESTION)

    def test_non_string_answers_are_rejected_for_every_question(self):
        for value in (None, 123, b"x", ["x"]):
            for qid in (self.QUESTION, "other"):
                with self.subTest(value=value, qid=qid), self.assertRaises(SensitiveText):
                    exam_privacy.ensure_exam_answer(value, qid)


@unittest.skipIf(skill_progress is None, "production deps absent locally; CI runs this")
class ProofChainEdges(unittest.TestCase):
    DAY0 = date(2026, 12, 1)

    def event(self, offset, q="synthetic-a", passed=True, first=True):
        return dict(day=self.DAY0 + timedelta(days=offset), question_id=q,
                    passed=passed, first=first)

    def test_empty_and_single_pass(self):
        self.assertEqual(skill_progress.proof_chain([]), [])
        self.assertEqual(len(skill_progress.proof_chain([self.event(0)])), 1)

    def test_gap_boundaries_are_exactly_one_then_seven_days(self):
        chain = skill_progress.proof_chain
        self.assertEqual(len(chain([self.event(0), self.event(0, "synthetic-b")])), 1)
        self.assertEqual(len(chain([self.event(0), self.event(1, "synthetic-b")])), 2)
        base = [self.event(0), self.event(1, "synthetic-b")]
        self.assertEqual(len(chain(base + [self.event(7, "synthetic-c")])), 2)
        self.assertEqual(len(chain(base + [self.event(8, "synthetic-c")])), 3)

    def test_chain_caps_at_three_proofs(self):
        events = [self.event(0), self.event(1, "synthetic-b"),
                  self.event(8, "synthetic-c"), self.event(40, "synthetic-d")]
        self.assertEqual(len(skill_progress.proof_chain(events)), 3)

    def test_only_fresh_family_first_submissions_advance(self):
        chain = skill_progress.proof_chain
        # Same question again, however late, is not a new family.
        self.assertEqual(len(chain([self.event(0), self.event(30)])), 1)
        # A retake (not first submission) cannot advance either.
        self.assertEqual(len(chain([self.event(0),
                                    self.event(30, "synthetic-b", first=False)])), 1)
        # A sibling alias of the same family cannot advance.
        with patch.dict(learning_links.FAMILY, {"synthetic-b": "synthetic-a"}):
            self.assertEqual(len(chain([self.event(0),
                                        self.event(30, "synthetic-b")])), 1)

    def test_failure_restarts_and_retake_can_rebaseline(self):
        events = [self.event(0), self.event(1, "synthetic-b"),
                  self.event(2, "synthetic-c", passed=False),
                  self.event(3, "synthetic-d")]
        chain = skill_progress.proof_chain(events)
        self.assertEqual([p["question_id"] for p in chain], ["synthetic-d"])
        self.assertEqual(len(skill_progress.proof_chain(
            [self.event(0, passed=False), self.event(1, "synthetic-b")])), 1)

    def test_summary_empty_and_mixed_rows(self):
        empty = skill_progress.summary([])
        self.assertEqual(empty["total"], 0)
        self.assertIsNone(empty["next_on"])
        self.assertTrue(all(empty[s] == 0 for s in skill_progress.STAGES))
        rows = [
            dict(stage="building", due=True, target={"question_id": "a"},
                 next_on=self.DAY0, options=["a"], chain=[1]),
            dict(stage="verified", due=False, target=None,
                 next_on=self.DAY0 + timedelta(days=3), options=["b"], chain=[1, 2]),
            dict(stage="retry", due=False, target={"question_id": "x"},
                 next_on=None, options=[], chain=[]),
            # Waiting but exhausted: counts as exhausted, not as next_on.
            dict(stage="history", due=False, target=None,
                 next_on=self.DAY0 + timedelta(days=1), options=[], chain=[]),
        ]
        summary = skill_progress.summary(rows)
        self.assertEqual((summary["total"], summary["ready"], summary["exhausted"]),
                         (4, 1, 1))
        self.assertEqual(summary["next_on"], self.DAY0 + timedelta(days=3))

    def test_reserved_protects_fewer_families_as_chain_grows(self):
        rows = [
            dict(stage="building", due=False, next_on=self.DAY0,
                 options=["a", "b", "c"], chain=[1]),
            dict(stage="verified", due=False, next_on=self.DAY0,
                 options=["d", "e"], chain=[1, 2]),
            # Already due: its options are for now, not reserved.
            dict(stage="building", due=True, next_on=self.DAY0,
                 options=["f"], chain=[1]),
            dict(stage="retry", due=False, next_on=None,
                 options=["g"], chain=[]),
        ]
        self.assertEqual(skill_progress.reserved(rows), {"a", "b", "d"})


@unittest.skipIf(impact_evidence is None, "production deps absent locally; CI runs this")
class ImpactEvidenceGuards(unittest.TestCase):
    """Every guard must return False before touching submissions/marks."""

    def setUp(self):
        self.q = "synthetic-q-new-0755"
        self.started = datetime(2026, 12, 11, 3, tzinfo=timezone.utc)
        self.start = dict(topic="Arrays", question_id=self.q,
                          started_at=self.started)
        self.when = self.started + timedelta(hours=1)
        self.point = dict(passed=True, first=True, question_id=self.q)
        self.first = {family(self.q): (self.when, 7, self.q)}
        self.checked_on = self.started.astimezone(LOCAL).date()

    def improved(self, **overrides):
        args = dict(point=self.point, first=self.first, archived=set(),
                    private=set(), checked_on=self.checked_on)
        args.update(overrides)

        def forbidden():
            raise AssertionError("submissions must not be read")
            yield

        return impact_evidence.improved(
            self.start, args["checked_on"], args["point"], {}, {}, None,
            args["archived"], args["first"], args["private"],
            submissions=forbidden())

    def test_checkpoint_must_be_a_first_pass_on_this_question(self):
        self.assertFalse(self.improved(point=None))
        self.assertFalse(self.improved(point=dict(self.point, passed=False)))
        self.assertFalse(self.improved(point=dict(self.point, first=False)))
        self.assertFalse(self.improved(
            point=dict(self.point, question_id="synthetic-other")))

    def test_current_attempt_must_exist_and_be_public_and_unarchived(self):
        self.assertFalse(self.improved(first={}))
        self.assertFalse(self.improved(private={7}))
        self.assertFalse(self.improved(archived={family(self.q)}))
        # A different question recorded as the family first also blocks.
        self.assertFalse(self.improved(
            first={family(self.q): (self.when, 7, "synthetic-other")}))

    def test_timing_guards(self):
        self.assertFalse(self.improved(
            checked_on=self.checked_on + timedelta(days=1)))
        self.assertFalse(self.improved(
            first={family(self.q): (self.started, 7, self.q)}))
        self.assertFalse(self.improved(
            first={family(self.q): (self.started - timedelta(hours=1), 7, self.q)}))


if __name__ == "__main__":
    unittest.main()
